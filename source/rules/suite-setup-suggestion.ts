import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule } from 'eslint';
import { expectNodeRange } from '../ast/node-location.ts';
import { getParentNode, isFunction } from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { getReferencesInRange, retainsReferenceBinding } from '../ast/scoped-references.ts';
import { getMochaStatement } from './mocha-structure-suggestion.ts';

export function suggestMovingSuiteSetup(
    context: Readonly<Rule.RuleContext>,
    node: unknown,
    handled: WeakSet<Rule.Node>
): NonNullable<Rule.ReportDescriptor['suggest']> {
    let statement = asRuleNode(node);
    for (;;) {
        const parent = getParentNode(statement);
        if (parent.type === 'BlockStatement') {
            break;
        }
        if (isFunction(parent) || parent.type === 'Program') {
            return [];
        }
        statement = parent;
    }

    const block = getParentNode(statement);
    const suiteCallback = getParentNode(block);
    if (
        block.type !== 'BlockStatement' || !isFunction(suiteCallback) ||
        handled.has(statement) || statement.type !== 'ExpressionStatement' &&
            (statement.type !== 'VariableDeclaration' || statement.kind !== 'const' ||
                statement.declarations.length !== 1 || statement.declarations[0]?.id.type !== 'Identifier')
    ) {
        return [];
    }

    const { sourceCode } = context;
    const tests = block
        .body
        .filter(function (member) {
            return member !== statement;
        })
        .map((member) => {
            if (
                member.type !== 'ExpressionStatement' || member.expression.type !== 'CallExpression' ||
                member.expression.callee.type !== 'Identifier' ||
                ![ 'it', 'specify', 'test' ].includes(member.expression.callee.name) ||
                getMochaStatement(asRuleNode(member.expression)) === null ||
                (findVariable(sourceCode.getScope(asRuleNode(member)), member.expression.callee.name)?.defs.length ??
                        0) > 0
            ) {
                return null;
            }
            const callback = member.expression.arguments.at(-1);
            return callback !== undefined && isFunction(callback) && callback.body.type === 'BlockStatement'
                ? callback.body
                : null;
        });

    if (
        tests.length === 0 || tests.includes(null) ||
        sourceCode.getCommentsBefore(statement).length > 0 || sourceCode.getCommentsAfter(statement).length > 0
    ) {
        return [];
    }

    const ranges = tests
        .filter(function (test) {
            return test !== null;
        })
        .map(expectNodeRange);
    const setupBinding = statement.type === 'VariableDeclaration' ? statement.declarations[0]?.id : undefined;
    if (setupBinding?.type === 'Identifier') {
        const variable = findVariable(sourceCode.getScope(block), setupBinding.name);
        if (
            variable === null || variable.references.some(function (reference) {
                const [ offset ] = expectNodeRange(reference.identifier);
                return ranges.every(function ([ from, to ]) {
                    return !(offset > from && offset < to);
                }) && !reference.init;
            }) || tests
                .some(function (test) {
                    return findVariable(sourceCode.getScope(asRuleNode(test)), setupBinding.name) !== variable;
                })
        ) {
            return [];
        }
    }

    const references = getReferencesInRange(sourceCode, expectNodeRange(statement));
    const hasConflictingReference = references.some(function (reference) {
        if (reference.identifier.name === 'eval' || reference.identifier.name === 'arguments') {
            return true;
        }
        return tests.some(function (test) {
            return test !== null && !retainsReferenceBinding(sourceCode, reference, asRuleNode(test));
        });
    });
    if (hasConflictingReference || /\b(?:this|super|await|yield)\b/u.test(sourceCode.getText(statement))) {
        return [];
    }

    handled.add(statement);
    return [ {
        desc: 'Move setup into each test.',
        fix(fixer) {
            return [
                fixer.remove(statement),
                ...ranges.map(function ([ from ]) {
                    return fixer.insertTextAfterRange([ from, from + 1 ], `\n${sourceCode.getText(statement)}\n`);
                })
            ];
        }
    } ];
}
