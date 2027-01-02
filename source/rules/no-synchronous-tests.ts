import type { Rule, SourceCode } from 'eslint';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import { type AnyFunction, isBlockStatement } from '../ast/node-types.ts';
import { isExplicitUndefined } from '../ast/return-statement.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { hasCallbackParameter } from '../mocha/callback-parameter.ts';
import type { InferSchemaOption, RuleContextWithOption } from '../rule-options.d.ts';
import { findReturnsWithResult } from './mocha-returned-results.ts';

const asyncMethods = [ 'async', 'callback', 'promise' ] as const;
const optionSchema = {
    type: 'object',
    properties: {
        allowedAsyncMethods: {
            type: 'array',
            items: {
                type: 'string',
                enum: asyncMethods
            },
            minItems: 1,
            uniqueItems: true
        }
    },
    additionalProperties: false
} as const;

type Option = InferSchemaOption<typeof optionSchema>;
type AsyncMethod = typeof asyncMethods[number];
type ResolvedOption = Option & { readonly allowedAsyncMethods: readonly AsyncMethod[]; };
const defaultOption: ResolvedOption = { allowedAsyncMethods: Array.from(asyncMethods) };
type AsyncCheck = (functionExpression: Readonly<AnyFunction>, sourceCode: Readonly<SourceCode>) => boolean;

function isAsyncFunction(functionExpression: Readonly<AnyFunction>): boolean {
    return functionExpression.async === true;
}

function doesReturnPromise(functionExpression: Readonly<AnyFunction>, sourceCode: Readonly<SourceCode>): boolean {
    const { body } = functionExpression;
    return isBlockStatement(body)
        ? findReturnsWithResult(sourceCode, body).length > 0
        : body.type !== 'Literal' && !isExplicitUndefined(asRuleNode(body));
}

const asyncChecksByMethod: Readonly<Record<AsyncMethod, AsyncCheck>> = {
    async: isAsyncFunction,
    callback: hasCallbackParameter,
    promise: doesReturnPromise
};

export const noSynchronousTestsRule: Readonly<Rule.RuleModule> = {
    meta: {
        type: 'suggestion',
        docs: {
            description: 'Disallow synchronous tests',
            recommended: false,
            url: 'https://github.com/lo1tuma/eslint-plugin-mocha/blob/main/documentation/rules/no-synchronous-tests.md'
        },
        schema: [ optionSchema ],
        defaultOptions: [ defaultOption ],
        messages: {
            unexpectedSynchronousTest: 'Unexpected synchronous test.'
        },
        languages: [ 'js/js' ]
    },
    create(context: RuleContextWithOption<ResolvedOption>) {
        const { allowedAsyncMethods } = context.options[0];
        const asyncChecks = allowedAsyncMethods.map<AsyncCheck>(function (method) {
            return asyncChecksByMethod[method];
        });

        return createMochaVisitors(context, {
            anyTestEntityCallback(visitorContext) {
                if (visitorContext.type !== 'testCase' && visitorContext.type !== 'hook') {
                    return;
                }

                for (const checkAsync of asyncChecks) {
                    if (checkAsync(visitorContext.node, context.sourceCode)) {
                        return;
                    }
                }

                context.report({ node: visitorContext.node, messageId: 'unexpectedSynchronousTest' });
            }
        });
    }
};
