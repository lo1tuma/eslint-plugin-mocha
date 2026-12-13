import type { Rule } from 'eslint';
import type { Except } from 'type-fest';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import type { AnyFunction, ReturnStatement } from '../ast/node-types.ts';
import { findReturnStatement } from '../ast/return-statement.ts';
import { getIdentifierCallbackParameter } from '../mocha/callback-parameter.ts';
import { prepareReturnEdit } from './mocha-return-suggestion.ts';
import { isLiteralOrUndefinedReturn } from './mocha-return-rule.ts';

function isFunctionCallWithName(
    node: Readonly<Except<Rule.Node, 'parent'>> | null | undefined,
    name: string
): boolean {
    return node?.type === 'CallExpression' &&
        node.callee.type === 'Identifier' &&
        node.callee.name === name;
}

function isAllowedReturnStatement(node: Readonly<ReturnStatement>, callbackName: string): boolean {
    if (isLiteralOrUndefinedReturn(node)) {
        return true;
    }

    return isFunctionCallWithName(node.argument, callbackName);
}

function usesCallback(node: Readonly<Except<Rule.Node, 'parent'>> | null | undefined, name: string): boolean {
    return node?.type === 'CallExpression' && !node.optional &&
        (isFunctionCallWithName(node, name) ||
            node.arguments.some(function (argument) {
                return argument.type === 'Identifier' && argument.name === name;
            }));
}

function suggestCallbackCompletion(
    context: Readonly<Rule.RuleContext>,
    node: Readonly<AnyFunction>,
    statement: Readonly<ReturnStatement> | null,
    name: string
): NonNullable<Rule.ReportDescriptor['suggest']> {
    if (node.async === true || !usesCallback(statement === null ? node.body : statement.argument, name)) {
        return [];
    }

    const edit = prepareReturnEdit(context.sourceCode, node, statement, 'callback');
    return edit === null ? [] : [ {
        messageId: 'completeThroughCallback',
        fix() {
            return edit;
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
