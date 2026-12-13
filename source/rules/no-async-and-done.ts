import type { Rule, Scope, SourceCode } from 'eslint';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import { type AnyFunction, isFunction } from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { type TraversableNode, visitChildNodes, visitWithoutNestedFunctions } from '../ast/visit-child-nodes.ts';
import { getIdentifierCallbackParameter, hasCallbackParameter } from '../mocha/callback-parameter.ts';
import { getLastOrThrow } from '../list.ts';
import { removeAsyncKeyword } from './async-keyword.ts';

type Suggestions = NonNullable<Rule.ReportDescriptor['suggest']>;

function canReadParameterIndirectly(source: Readonly<SourceCode>, body: Readonly<TraversableNode>): boolean {
    const references: TraversableNode[] = [];
    function scan(child: Readonly<TraversableNode>): void {
        if (child.type === 'Identifier' && (child.name === 'arguments' || child.name === 'eval')) {
            references.push(child);
        } else {
            visitChildNodes(source, child, scan);
        }
    }

    scan(body);
    return references.length > 0;
}

function hasParameterComments(source: Readonly<SourceCode>, parameter: Rule.Node): boolean {
    return source.getCommentsBefore(parameter).length > 0 ||
        source.getCommentsAfter(parameter).length > 0 || source.getCommentsInside(parameter).length > 0;
}

function canRemoveParameter(source: Readonly<SourceCode>, node: Readonly<AnyFunction>, parameter: Rule.Node): boolean {
    const namedFunction = node.type === 'FunctionExpression' && node.id !== null;
    return !namedFunction && !canReadParameterIndirectly(source, node.body) && !hasParameterComments(source, parameter);
}

function suggestPromiseMode(
    source: Readonly<SourceCode>,
    node: Readonly<AnyFunction>,
    parameter: Rule.Node
): Suggestions {
    if (
        !canRemoveParameter(source, node, parameter)
    ) {
        return [];
    }

    const before = getLastOrThrow(source.getTokensBefore(parameter, 1));
    const after = getLastOrThrow(source.getTokensAfter(parameter, 1));
    return [ {
        messageId: 'keepPromiseMode',
        fix(fixer) {
            if (before.value === 'async') {
                return fixer.replaceText(parameter, '()');
            }
            const start = before.value === ',' ? before.range[0] : before.range[1];
            const end = after.value === ',' ? after.range[1] : after.range[0];
            return fixer.removeRange([ start, end ]);
        }
    } ];
}

function containsValueReturn(source: Readonly<SourceCode>, node: Readonly<AnyFunction>): boolean {
    const values: TraversableNode[] = [];
    visitWithoutNestedFunctions(source, node.body, function (child) {
        if (child.type === 'ReturnStatement' && child.argument !== null) {
            values.push(child);
        }
    });
    return values.length > 0;
}

function callsWithCallback(node: Readonly<AnyFunction>, variable: Readonly<Scope.Variable>): boolean {
    if (node.body.type !== 'BlockStatement') {
        return false;
    }

    return node.body.body.some(function (statement) {
        if (statement.type !== 'ExpressionStatement' || statement.expression.type !== 'CallExpression') {
            return false;
        }
        const { callee, arguments: args } = statement.expression;
        return variable.references.some(function (reference) {
            return [ callee, ...args ].some(function (candidate) {
                return Object.is(candidate, reference.identifier);
            });
        });
    });
}

function suggestCallbackMode(
    source: Readonly<SourceCode>,
    node: Readonly<AnyFunction>,
    variable: Readonly<Scope.Variable>
): Suggestions {
    return callsWithCallback(node, variable) && !containsValueReturn(source, node) ?
        [ {
            messageId: 'keepCallbackMode',
            fix(fixer) {
                return removeAsyncKeyword(source, fixer, node);
            }
        } ] :
        [];
}

function suggestCompletionMode(context: Readonly<Rule.RuleContext>, node: Readonly<AnyFunction>): Suggestions {
    const callback = getIdentifierCallbackParameter(node);
    if (callback === undefined || node.params.at(-1) !== callback) {
        return [];
    }

    const { sourceCode } = context;
    const declarations = sourceCode.getDeclaredVariables(asRuleNode(node));
    const variable = getLastOrThrow(declarations.filter(function (candidate) {
        return candidate.identifiers.some(function (identifier) {
            return Object.is(identifier, callback);
        });
    }));
    return variable.references.length === 0
        ? suggestPromiseMode(sourceCode, node, asRuleNode(callback))
        : suggestCallbackMode(sourceCode, node, variable);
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
                if (isFunction(node) && node.async === true && hasCallbackParameter(node)) {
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
