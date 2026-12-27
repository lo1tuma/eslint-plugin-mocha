import type { Rule } from 'eslint';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import { type AnyFunction, isCallExpression, isIdentifier, type ReturnStatement } from '../ast/node-types.ts';
import { expectReturnedExpression, findReturnStatement } from '../ast/return-statement.ts';
import type { TraversableNode } from '../ast/visit-child-nodes.ts';
import { getIdentifierCallbackParameter } from '../mocha/callback-parameter.ts';
import { prepareReturnEdit } from './mocha-return-suggestion.ts';
import { isLiteralOrUndefinedReturn } from './mocha-return-rule.ts';

function isIdentifierWithName(node: Readonly<TraversableNode>, name: string): boolean {
    return isIdentifier(node) && node.name === name;
}

function isFunctionCallWithName(node: Readonly<TraversableNode>, name: string): boolean {
    return isCallExpression(node) && isIdentifierWithName(node.callee, name);
}

function isAllowedReturnStatement(node: Readonly<ReturnStatement>, callbackName: string): boolean {
    if (isLiteralOrUndefinedReturn(node)) {
        return true;
    }

    return isFunctionCallWithName(expectReturnedExpression(node), callbackName);
}

function usesCallback(node: Readonly<TraversableNode>, name: string): boolean {
    return isCallExpression(node) && !node.optional &&
        [ node.callee, ...node.arguments ].some(function (candidate) {
            return isIdentifierWithName(candidate, name);
        });
}

function suggestCallbackCompletion(
    context: Readonly<Rule.RuleContext>,
    node: Readonly<AnyFunction>,
    statement: Readonly<ReturnStatement> | null,
    name: string
): NonNullable<Rule.ReportDescriptor['suggest']> {
    const result = statement === null ? node.body : expectReturnedExpression(statement);
    if (node.async === true || !usesCallback(result, name)) {
        return [];
    }

    return [ {
        messageId: 'completeThroughCallback',
        fix() {
            return prepareReturnEdit(context.sourceCode, node, statement, false);
        }
    } ];
}

function checkNodeForReturnAndDone(context: Readonly<Rule.RuleContext>, node: Readonly<AnyFunction>): void {
    const callbackParameter = getIdentifierCallbackParameter(node);

    if (callbackParameter === undefined) {
        return;
    }

    if (node.body.type !== 'BlockStatement') {
        context.report({
            node: node.body,
            messageId: 'implicitReturnWithCallback',
            suggest: suggestCallbackCompletion(context, node, null, callbackParameter.name)
        });
        return;
    }
    const returnStatement = findReturnStatement(node.body.body);

    if (returnStatement !== undefined && !isAllowedReturnStatement(returnStatement, callbackParameter.name)) {
        context.report({
            node: returnStatement,
            messageId: 'unexpectedReturnWithCallback',
            suggest: suggestCallbackCompletion(context, node, returnStatement, callbackParameter.name)
        });
    }
}

export const noReturnAndDoneRule: Readonly<Rule.RuleModule> = {
    meta: {
        type: 'problem',
        docs: {
            description: 'Disallow returning in a test or hook function that uses a callback',
            recommended: true,
            url: 'https://github.com/lo1tuma/eslint-plugin-mocha/blob/main/documentation/rules/no-return-and-done.md'
        },
        hasSuggestions: true,
        schema: [],
        messages: {
            completeThroughCallback: 'Complete through the callback.',
            implicitReturnWithCallback: 'Confusing implicit return in a test with callback',
            unexpectedReturnWithCallback: 'Unexpected use of `return` in a test with callback'
        },
        languages: [ 'js/js' ]
    },
    create(context) {
        return createMochaVisitors(context, {
            anyTestEntityCallback(visitorContext) {
                checkNodeForReturnAndDone(context, visitorContext.node);
            }
        });
    }
};
