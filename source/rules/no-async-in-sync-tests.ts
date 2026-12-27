import type { Rule, SourceCode } from 'eslint';
import {
    getParserServicesWithTypeInformation,
    hasPromiseLikeType,
    isKnownPromiseChain,
    type ParserServicesWithTypeInformation,
    promiseMethodNames
} from '../ast/known-promise.ts';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import { type AnyFunction, isFunction } from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { type TraversableNode, visitWithoutNestedFunctions } from '../ast/visit-child-nodes.ts';
import { getIdentifierCallbackParameter, hasCallbackParameter } from '../mocha/callback-parameter.ts';
import { getRuleOption, type InferSchemaOption } from '../rule-options.ts';
import { trackMochaCompletionPaths } from './mocha-completion-paths.ts';
import { isScheduledAsyncCall } from './mocha-scheduled-async-call.ts';

type CallExpression = Extract<TraversableNode, { readonly type: 'CallExpression'; }>;
type UnexpectedAsyncOperation = {
    readonly messageId:
        'unexpectedCallbackAsyncOperation' |
        'unexpectedPromiseAsyncOperation' |
        'unexpectedScheduledAsyncOperation';
    readonly node: TraversableNode;
};

const errorCallbackNames: ReadonlySet<string | undefined> = new Set([ 'err', 'error' ]);
const optionSchema = {
    type: 'object',
    properties: {
        allowedAsyncMethods: {
            type: 'array',
            items: {
                type: 'string'
            }
        }
    },
    additionalProperties: false
} as const;
type Option = InferSchemaOption<typeof optionSchema>;
type ResolvedOption = Option & { readonly allowedAsyncMethods: readonly string[]; };
const defaultOption: ResolvedOption = { allowedAsyncMethods: [] };

function unwrapChainExpression(node: Readonly<TraversableNode>): Readonly<TraversableNode> {
    return node.type === 'ChainExpression' ? node.expression : node;
}

function getNamedPropertyName(
    node: Readonly<Extract<TraversableNode, { readonly type: 'MemberExpression'; }>>
): string | undefined {
    return !node.computed && node.property.type === 'Identifier' ? node.property.name : undefined;
}

function getStaticPropertyName(node: Readonly<TraversableNode>): string | undefined {
    if (node.type !== 'MemberExpression') {
        return undefined;
    }

    if (node.property.type === 'Literal') {
        return String(node.property.value);
    }

    return getNamedPropertyName(node);
}

function isPromiseMethodCall(node: Readonly<CallExpression>): boolean {
    const callee = unwrapChainExpression(node.callee);

    return promiseMethodNames.has(getStaticPropertyName(callee));
}

function collectCallExpressions(
    sourceCode: Readonly<SourceCode>,
    expression: Readonly<TraversableNode>
): readonly Readonly<CallExpression>[] {
    const callExpressions: CallExpression[] = [];

    visitWithoutNestedFunctions(sourceCode, expression, function (node) {
        if (node.type === 'CallExpression') {
            callExpressions.push(node);
        }
    });

    return callExpressions;
}

function findPromiseMethodCall(
    sourceCode: Readonly<SourceCode>,
    expression: Readonly<TraversableNode>
): Readonly<CallExpression | undefined> {
    return collectCallExpressions(sourceCode, expression).find(isPromiseMethodCall);
}

function hasErrorFirstCallback(node: Readonly<AnyFunction>): boolean {
    return errorCallbackNames.has(getIdentifierCallbackParameter(node)?.name);
}

function hasInlineErrorFirstCallback(node: Readonly<CallExpression>): boolean {
    return node.arguments.some(function (argument) {
        return isFunction(argument) && hasErrorFirstCallback(argument);
    });
}

function findCallbackBasedAsyncCall(
    sourceCode: Readonly<SourceCode>,
    expression: Readonly<TraversableNode>
): Readonly<CallExpression | undefined> {
    return collectCallExpressions(sourceCode, expression).find(hasInlineErrorFirstCallback);
}

function findScheduledAsyncCall(
    sourceCode: Readonly<SourceCode>,
    expression: Readonly<TraversableNode>,
    allowedAsyncMethods: ReadonlySet<string>
): Readonly<CallExpression | undefined> {
    return collectCallExpressions(sourceCode, expression).find(function (callExpression) {
        return isScheduledAsyncCall(sourceCode, callExpression, allowedAsyncMethods);
    });
}

function isReturnedPromise(
    sourceCode: Readonly<SourceCode>,
    parserServices: Readonly<ParserServicesWithTypeInformation> | undefined,
    expression: Readonly<TraversableNode>
): boolean {
    if (parserServices !== undefined) {
        return hasPromiseLikeType(parserServices, expression);
    }
    const value = unwrapChainExpression(expression);
    return isKnownPromiseChain(sourceCode, value) || value.type === 'CallExpression' && isPromiseMethodCall(value);
}

function createUnexpectedAsyncOperation(
    node: Readonly<TraversableNode>,
    messageId: UnexpectedAsyncOperation['messageId']
): Readonly<UnexpectedAsyncOperation> {
    return { node, messageId };
}

function findPromiseLikeExpression(
    sourceCode: Readonly<SourceCode>,
    parserServices: Readonly<ParserServicesWithTypeInformation>,
    expression: Readonly<TraversableNode>
): Readonly<TraversableNode> | undefined {
    if (hasPromiseLikeType(parserServices, expression)) {
        return expression;
    }

    return collectCallExpressions(sourceCode, expression).find(function (call) {
        return hasPromiseLikeType(parserServices, call);
    });
}

function findUnexpectedPromiseAsyncOperation(
    sourceCode: Readonly<SourceCode>,
    parserServices: Readonly<ParserServicesWithTypeInformation> | undefined,
    expression: Readonly<TraversableNode>
): Readonly<UnexpectedAsyncOperation | undefined> {
    const promise = parserServices === undefined
        ? findPromiseMethodCall(sourceCode, expression)
        : findPromiseLikeExpression(sourceCode, parserServices, expression);

    return promise === undefined
        ? undefined
        : createUnexpectedAsyncOperation(promise, 'unexpectedPromiseAsyncOperation');
}

function findUnexpectedScheduledAsyncOperation(
    sourceCode: Readonly<SourceCode>,
    expression: Readonly<TraversableNode>,
    allowedAsyncMethods: ReadonlySet<string>
): Readonly<UnexpectedAsyncOperation | undefined> {
    const scheduledAsyncCall = findScheduledAsyncCall(sourceCode, expression, allowedAsyncMethods);

    return scheduledAsyncCall === undefined
        ? undefined
        : createUnexpectedAsyncOperation(scheduledAsyncCall, 'unexpectedScheduledAsyncOperation');
}

function findUnexpectedAsyncOperation(
    sourceCode: Readonly<SourceCode>,
    parserServices: Readonly<ParserServicesWithTypeInformation> | undefined,
    expression: Readonly<TraversableNode>,
    allowedAsyncMethods: ReadonlySet<string>
): Readonly<UnexpectedAsyncOperation> | undefined {
    const unexpectedPromiseAsyncOperation = findUnexpectedPromiseAsyncOperation(
        sourceCode,
        parserServices,
        expression
    );

    if (unexpectedPromiseAsyncOperation !== undefined) {
        return unexpectedPromiseAsyncOperation;
    }

    const unexpectedScheduledAsyncOperation = findUnexpectedScheduledAsyncOperation(
        sourceCode,
        expression,
        allowedAsyncMethods
    );

    if (unexpectedScheduledAsyncOperation !== undefined) {
        return unexpectedScheduledAsyncOperation;
    }

    const callbackBasedAsyncCall = findCallbackBasedAsyncCall(sourceCode, expression);

    return callbackBasedAsyncCall === undefined
        ? undefined
        : createUnexpectedAsyncOperation(callbackBasedAsyncCall, 'unexpectedCallbackAsyncOperation');
}

type ExpressionStatement = Extract<TraversableNode, { readonly type: 'ExpressionStatement'; }>;

function findReturnableStatement(callback: Readonly<AnyFunction>): Readonly<ExpressionStatement> | null {
    const final = callback.body.type === 'BlockStatement' ? callback.body.body.at(-1) : undefined;
    return final?.type === 'ExpressionStatement' && final.expression.type !== 'ChainExpression' ? final : null;
}

function isKnownPromise(
    sourceCode: Readonly<SourceCode>,
    services: Readonly<ParserServicesWithTypeInformation> | undefined,
    expression: Readonly<TraversableNode>
): boolean {
    return services === undefined
        ? isKnownPromiseChain(sourceCode, expression)
        : hasPromiseLikeType(services, expression);
}

function suggestReturningPromise(
    sourceCode: Readonly<SourceCode>,
    callback: Readonly<AnyFunction>,
    operations: readonly Readonly<UnexpectedAsyncOperation>[],
    services: Readonly<ParserServicesWithTypeInformation> | undefined
): NonNullable<Rule.ReportDescriptor['suggest']> {
    const statement = findReturnableStatement(callback);
    if (statement === null) {
        return [];
    }
    const { expression } = statement;
    const isOnlyUnexpectedPromise = operations.every(function ({ messageId, node }) {
        return messageId === 'unexpectedPromiseAsyncOperation' && node === expression;
    });
    return isOnlyUnexpectedPromise && isKnownPromise(sourceCode, services, expression)
        ? [ {
            messageId: 'returnPromise',
            fix(fixer) {
                return fixer.insertTextBefore(asRuleNode(statement), 'return ');
            }
        } ]
        : [];
}

function reportUnexpectedOperations(
    context: Readonly<Rule.RuleContext>,
    callback: Readonly<AnyFunction>,
    operations: readonly Readonly<UnexpectedAsyncOperation>[],
    services: Readonly<ParserServicesWithTypeInformation> | undefined
): void {
    for (const operation of operations) {
        context.report({
            node: asRuleNode(operation.node),
            messageId: operation.messageId,
            suggest: suggestReturningPromise(context.sourceCode, callback, operations, services)
        });
    }
}

export const noAsyncInSyncTestsRule: Readonly<Rule.RuleModule> = {
    meta: {
        type: 'problem',
        docs: {
            description: 'Disallow async operations in synchronous tests or hooks',
            recommended: true,
            url: 'https://github.com/lo1tuma/eslint-plugin-mocha/blob/main/documentation/rules/no-async-in-sync-tests.md'
        },
        hasSuggestions: true,
        schema: [ optionSchema ],
        defaultOptions: [ defaultOption ],
        messages: {
            returnPromise: 'Return the promise to Mocha.',
            unexpectedCallbackAsyncOperation:
                'Unexpected callback-based async operation in a synchronous test or hook.',
            unexpectedPromiseAsyncOperation: 'Unexpected promise-based async operation in a synchronous test or hook.',
            unexpectedScheduledAsyncOperation: 'Unexpected scheduled async operation in a synchronous test or hook.'
        },
        languages: [ 'js/js' ]
    },
    create(context) {
        const { sourceCode } = context;
        const { allowedAsyncMethods } = getRuleOption<ResolvedOption>(context);
        const allowedAsyncMethodSet = new Set(allowedAsyncMethods);
        const parserServices = getParserServicesWithTypeInformation(sourceCode);
        const callbacks = new WeakSet<Rule.Node>();

        function reportUnexpectedAsyncOperations(
            node: Readonly<AnyFunction>,
            expressions: readonly TraversableNode[]
        ): void {
            const operations: Readonly<UnexpectedAsyncOperation>[] = [];
            for (const expression of expressions) {
                const unexpectedAsyncOperation = findUnexpectedAsyncOperation(
                    sourceCode,
                    parserServices,
                    expression,
                    allowedAsyncMethodSet
                );

                if (unexpectedAsyncOperation !== undefined) {
                    operations.push(unexpectedAsyncOperation);
                }
            }
            reportUnexpectedOperations(context, node, operations, parserServices);
        }

        return createMochaVisitors(context, {
            ...trackMochaCompletionPaths(callbacks, function (expression) {
                return isReturnedPromise(sourceCode, parserServices, expression);
            }, reportUnexpectedAsyncOperations),
            anyTestEntityCallback({ node, type }) {
                if (type !== 'suite' && node.async !== true && !hasCallbackParameter(node)) {
                    callbacks.add(node);
                }
            }
        });
    }
};
