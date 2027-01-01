import type { Rule, SourceCode } from 'eslint';
import { findAccessibleFields } from '../ast/class-members.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import type { CallbackHandlingOperation } from '../callback-handling-state.ts';
import { getDestructuringAssignments } from '../destructured-bindings.ts';
import { getMemberExpressionBindingAndProperty, getTrackedBinding } from '../tracked-callback-reference-state.ts';

type RecordOperation = (operation: Readonly<CallbackHandlingOperation>) => void;

function recordMemberPropertyAssignment(
    sourceCode: Readonly<SourceCode>,
    recordOperation: RecordOperation,
    node: Readonly<Rule.Node>,
    memberExpression: Parameters<typeof getMemberExpressionBindingAndProperty>[1]
): void {
    const bindingAndProperty = getMemberExpressionBindingAndProperty(sourceCode, memberExpression);

    if (bindingAndProperty === undefined) {
        return;
    }

    recordOperation({
        node,
        propertyName: bindingAndProperty.propertyName,
        source: null,
        target: bindingAndProperty.binding,
        type: 'containerPropertyAssignment'
    });
}

function recordDestructuring(
    sourceCode: Readonly<SourceCode>,
    recordOperation: RecordOperation,
    node: Readonly<Parameters<Exclude<Rule.RuleListener['VariableDeclarator'], undefined>>[0]>
): void {
    const source = node.init ?? null;
    if (source === null) {
        return;
    }

    const assignments = getDestructuringAssignments(sourceCode, asRuleNode(node.id), asRuleNode(source));
    for (const assignment of assignments) {
        recordOperation({ ...assignment, node, type: 'destructuringAssignment' });
    }
}

export function createCallbackAssignmentVisitors(
    sourceCode: Readonly<SourceCode>,
    recordOperation: RecordOperation
): Readonly<Rule.RuleListener> {
    return {
        'VariableDeclarator:exit'(node) {
            if (node.id.type !== 'Identifier') {
                recordDestructuring(sourceCode, recordOperation, node);
                return;
            }

            recordOperation({
                node,
                source: node.init === null ? null : asRuleNode(node.init),
                target: getTrackedBinding(sourceCode, node.id),
                type: 'bindingAssignment'
            });
        },

        'ClassDeclaration:exit'(node) {
            if (findAccessibleFields(sourceCode, node).length > 0) {
                sourceCode.getDeclaredVariables(node).forEach(function (target) {
                    recordOperation({ node, source: node, target, type: 'bindingAssignment' });
                });
            }
        },

        'AssignmentExpression:exit'(node) {
            if (node.left.type === 'Identifier') {
                recordOperation({
                    node,
                    source: asRuleNode(node.right),
                    target: getTrackedBinding(sourceCode, node.left),
                    type: 'bindingAssignment'
                });
                return;
            }

            if (node.left.type !== 'MemberExpression') {
                return;
            }

            const bindingAndProperty = getMemberExpressionBindingAndProperty(sourceCode, node.left);

            if (bindingAndProperty === undefined) {
                return;
            }

            recordOperation({
                node,
                propertyName: bindingAndProperty.propertyName,
                source: asRuleNode(node.right),
                target: bindingAndProperty.binding,
                type: 'containerPropertyAssignment'
            });
        },

        'UpdateExpression:exit'(node) {
            if (node.argument.type === 'Identifier') {
                recordOperation({
                    node,
                    source: null,
                    target: getTrackedBinding(sourceCode, node.argument),
                    type: 'bindingAssignment'
                });
                return;
            }

            if (node.argument.type !== 'MemberExpression') {
                return;
            }

            recordMemberPropertyAssignment(sourceCode, recordOperation, node, node.argument);
        },

        'UnaryExpression:exit'(node) {
            if (node.operator !== 'delete' || node.argument.type !== 'MemberExpression') {
                return;
            }

            recordMemberPropertyAssignment(sourceCode, recordOperation, node, node.argument);
        }
    };
}
