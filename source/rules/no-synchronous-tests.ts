import type { Rule } from 'eslint';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import { type AnyFunction, type BlockStatement, isBlockStatement, isReturnStatement } from '../ast/node-types.ts';
import { getRuleOption, type InferSchemaOption } from '../rule-options.ts';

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
type AsyncCheck = (functionExpression: Readonly<AnyFunction>) => boolean;

function hasAsyncCallback(functionExpression: Readonly<AnyFunction>): boolean {
    return functionExpression.params.length === 1;
}

function isAsyncFunction(functionExpression: Readonly<AnyFunction>): boolean {
    return functionExpression.async === true;
}

function mayReturnPromise(statement: Readonly<BlockStatement['body'][number]>): boolean {
    const returned = isReturnStatement(statement) ? statement.argument ?? null : null;
    return returned !== null && returned.type !== 'Literal';
}

function doesReturnPromise(functionExpression: Readonly<AnyFunction>): boolean {
    const { body } = functionExpression;
    return isBlockStatement(body) ? body.body.some(mayReturnPromise) : body.type !== 'Literal';
}

const asyncChecksByMethod: Readonly<Record<AsyncMethod, AsyncCheck>> = {
    async: isAsyncFunction,
    callback: hasAsyncCallback,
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
    create(context) {
        const { allowedAsyncMethods } = getRuleOption<ResolvedOption>(context);
        const asyncChecks = allowedAsyncMethods.map<AsyncCheck>(function (method) {
            return asyncChecksByMethod[method];
        });

        return createMochaVisitors(context, {
            anyTestEntityCallback(visitorContext) {
                if (visitorContext.type !== 'testCase' && visitorContext.type !== 'hook') {
                    return;
                }

                for (const checkAsync of asyncChecks) {
                    if (checkAsync(visitorContext.node)) {
                        return;
                    }
                }

                context.report({ node: visitorContext.node, messageId: 'unexpectedSynchronousTest' });
            }
        });
    }
};
