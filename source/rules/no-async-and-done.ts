import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule } from 'eslint';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import { type AnyFunction, isFunction } from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { visitChildNodes, visitWithoutNestedFunctions } from '../ast/visit-child-nodes.ts';
import { getIdentifierCallbackParameter, hasCallbackParameter } from '../mocha/callback-parameter.ts';
import { removeAsyncKeyword } from './async-keyword.ts';

type Suggestion = NonNullable<Rule.ReportDescriptor['suggest']>[number];

function suggestPromiseMode(
    context: Readonly<Rule.RuleContext>,
    node: Readonly<AnyFunction>,
    parameter: Rule.Node
): Suggestion[] {
    const { sourceCode } = context;
    let mayReadParameter = false;

    function scan(child: Readonly<Parameters<typeof visitChildNodes>[1]>): void {
        if (child.type === 'Identifier' && (child.name === 'arguments' || child.name === 'eval')) {
            mayReadParameter = true;
        }

        if (!mayReadParameter) {
            visitChildNodes(sourceCode, child, scan);
        }
    }

    scan(node.body);
    if (mayReadParameter || node.type === 'FunctionExpression' && node.id !== null) {
        return [];
    }

    const before = sourceCode.getTokenBefore(parameter);
    const after = sourceCode.getTokenAfter(parameter);
    if (before === null || after === null) {
        return [];
    }

    const leadingComments = sourceCode.getCommentsBefore(parameter);
    const trailingComments = sourceCode.getCommentsAfter(parameter);
    if (
        leadingComments.length > 0 || trailingComments.length > 0 || sourceCode.getCommentsInside(parameter).length > 0
    ) {
        return [];
    }

    const start = before.value === ',' ? before.range[0] : before.range[1];
    const end = after.value === ',' ? after.range[1] : after.range[0];
    return [ {
        messageId: 'keepPromiseMode',
        fix(fixer) {
            return before.value === 'async'
                ? fixer.replaceText(parameter, '()')
                : fixer.removeRange([ start, end ]);
        }
    } ];
}

function suggestCompletionMode(context: Readonly<Rule.RuleContext>, node: Readonly<AnyFunction>): Suggestion[] {
    const callback = getIdentifierCallbackParameter(node);
    if (
        callback === undefined || node.params.at(-1) !== callback || node.params.length > 2 ||
        node.params.length === 2 && (node.params[0]?.type !== 'Identifier' || node.params[0].name !== 'this')
    ) {
        return [];
    }

    const parameter = asRuleNode(callback);
    const scope = context.sourceCode.getScope(asRuleNode(node));
    const variable = findVariable(scope, callback.name);
    if (variable === null) {
        return [];
    }

    if (variable.references.length === 0) {
        return suggestPromiseMode(context, node, parameter);
    }

    if (node.body.type !== 'BlockStatement') {
        return [];
    }

    let returnsValue = false;
    visitWithoutNestedFunctions(context.sourceCode, node.body, function (child) {
        returnsValue = returnsValue || child.type === 'ReturnStatement' && child.argument !== null;
    });

    const usesCallback = node.body.body.some((statement) => {
        if (statement.type !== 'ExpressionStatement' || statement.expression.type !== 'CallExpression') {
            return false;
        }
        const { callee, arguments: args } = statement.expression;
        return [ callee, ...args ].some(function (candidate) {
            return variable.references.some(function (reference) {
                return reference.identifier === candidate;
            });
        });
    });

    return !returnsValue && usesCallback ?
        [ {
            messageId: 'keepCallbackMode',
            fix(fixer) {
                return removeAsyncKeyword(context.sourceCode, fixer, node);
            }
        } ] :
        [];
}

export const noAsyncAndDoneRule: Readonly<Rule.RuleModule> = {
    meta: {
        type: 'problem',
        docs: {
            description: 'Disallow async functions that also use a Mocha callback',
            recommended: true,
            url: 'https://github.com/lo1tuma/eslint-plugin-mocha/blob/main/documentation/rules/no-async-and-done.md'
        },
        hasSuggestions: true,
        schema: [],
        messages: {
            unexpectedAsyncAndDone: 'Do not use an async function together with a Mocha callback parameter',
            keepPromiseMode: 'Remove the unused callback parameter to keep promise mode.',
            keepCallbackMode: 'Remove async to keep callback mode.'
        },
        languages: [ 'js/js' ]
    },
    create(context) {
        return createMochaVisitors(context, {
            anyTestEntityCallback({ node }) {
                if (isFunction(node) && node.async && hasCallbackParameter(node)) {
                    context.report({
                        node,
                        messageId: 'unexpectedAsyncAndDone',
                        suggest: suggestCompletionMode(context, node)
                    });
                }
            }
        });
    }
};
