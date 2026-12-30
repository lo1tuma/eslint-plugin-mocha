import type { Rule } from 'eslint';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import type { AnyFunction, ReturnStatement } from '../ast/node-types.ts';
import { expectReturnedExpression } from '../ast/return-statement.ts';
import type { TraversableNode } from '../ast/visit-child-nodes.ts';
import { prepareReturnEdit } from './mocha-return-suggestion.ts';
import { findReturnsWithResult, isReturnOfSkip } from './mocha-returned-results.ts';

function isAwaitableExpression(expression: Readonly<TraversableNode>): boolean {
    return expression.type === 'CallExpression' || expression.type === 'AwaitExpression';
}

function suggestAwaitingResult(
    context: Readonly<Rule.RuleContext>,
    callback: Readonly<AnyFunction>,
    statement: Readonly<ReturnStatement> | null
): NonNullable<Rule.ReportDescriptor['suggest']> {
    const expression = statement === null ? callback.body : expectReturnedExpression(statement);
    if (!isAwaitableExpression(expression)) {
        return [];
    }

    return [ {
        messageId: 'awaitWithoutReturning',
        fix() {
            return prepareReturnEdit(context.sourceCode, callback, statement, true);
        }
    } ];
}

function checkNodeForReturnFromAsync(context: Readonly<Rule.RuleContext>, node: Readonly<AnyFunction>): void {
    if (node.async !== true) {
        return;
    }

    if (node.body.type !== 'BlockStatement') {
        context.report({
            node: node.body,
            messageId: 'implicitReturnWithAsync',
            suggest: suggestAwaitingResult(context, node, null)
        });
        return;
    }

    for (const returnStatement of findReturnsWithResult(context.sourceCode, node.body)) {
        if (!isReturnOfSkip(returnStatement)) {
            context.report({
                node: returnStatement,
                messageId: 'unexpectedReturnWithAsync',
                suggest: suggestAwaitingResult(context, node, returnStatement)
            });
        }
    }
}

export const noReturnFromAsyncRule: Readonly<Rule.RuleModule> = {
    meta: {
        type: 'suggestion',
        docs: {
            description: 'Disallow returning from an async test or hook',
            recommended: false,
            url: 'https://github.com/lo1tuma/eslint-plugin-mocha/blob/main/documentation/rules/no-return-from-async.md'
        },
        hasSuggestions: true,
        schema: [],
        messages: {
            awaitWithoutReturning: 'Await the result without returning it.',
            implicitReturnWithAsync: 'Confusing implicit return in a test with an async function',
            unexpectedReturnWithAsync: 'Unexpected use of `return` in a test with an async function'
        },
        languages: [ 'js/js' ]
    },
    create(context) {
        return createMochaVisitors(context, {
            anyTestEntityCallback(visitorContext) {
                checkNodeForReturnFromAsync(context, visitorContext.node);
            }
        });
    }
};
