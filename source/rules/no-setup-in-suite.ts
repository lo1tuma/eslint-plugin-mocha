import type { Rule } from 'eslint';
import { extractMemberExpressionPath, isConstantPath } from '../ast/member-expression.ts';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import { type CallExpression, isFunction, type MemberExpression } from '../ast/node-types.ts';
import { isSuiteConfigCall } from '../mocha/config-call.ts';
import { reformatLastPathSegmentWithCallExpressions } from '../mocha/name-details.ts';
import { convertNameToPathArray, isSamePath } from '../mocha/path.ts';
import type { RuleContextWithOption } from '../rule-options.d.ts';
import { suggestMovingSuiteSetup } from './suite-setup-suggestion.ts';
import {
    allowMochaCallOptionSchema,
    defaultAllowMochaCallOption,
    normalizeMochaCallName,
    type ResolvedAllowMochaCallOption
} from './mocha-call-allowance.ts';

function isNestedInSuiteBlock(node: Readonly<Rule.Node>, suiteCallbacks: Readonly<WeakSet<Rule.Node>>): boolean {
    const { parent } = node;
    if (parent === null) {
        return false;
    }
    return isFunction(parent) ? suiteCallbacks.has(parent) : isNestedInSuiteBlock(parent, suiteCallbacks);
}

function reportCallExpression(
    context: Readonly<Rule.RuleContext>,
    callExpression: Readonly<CallExpression>,
    handled: WeakSet<Rule.Node>
): void {
    context.report({
        messageId: 'unexpectedFunctionCall',
        node: callExpression.callee,
        suggest: suggestMovingSuiteSetup(context, callExpression, handled)
    });
}

function reportMemberExpression(
    context: Readonly<Rule.RuleContext>,
    memberExpression: Readonly<MemberExpression>,
    handled: WeakSet<Rule.Node>
): void {
    context.report({
        messageId: 'unexpectedMemberExpression',
        node: memberExpression,
        suggest: suggestMovingSuiteSetup(context, memberExpression, handled)
    });
}

function normalizeAllowedCall(value: unknown): readonly string[] {
    const path = convertNameToPathArray(normalizeMochaCallName(value));
    const [ lastPathSegment ] = path.slice(-1);

    return [ ...path.slice(0, -1), normalizeMochaCallName(lastPathSegment) ];
}

export const noSetupInSuiteRule: Readonly<Rule.RuleModule> = {
    meta: {
        type: 'suggestion',
        docs: {
            description: 'Disallow setup in suite blocks',
            recommended: false,
            url: 'https://github.com/lo1tuma/eslint-plugin-mocha/blob/main/documentation/rules/no-setup-in-suite.md'
        },
        hasSuggestions: true,
        schema: [ allowMochaCallOptionSchema ],
        defaultOptions: [ defaultAllowMochaCallOption ],
        messages: {
            unexpectedFunctionCall: 'Unexpected function call in suite block.',
            unexpectedMemberExpression:
                'Unexpected member expression in suite block. Member expressions may call functions via getters.'
        },
        languages: [ 'js/js' ]
    },
    create(context: RuleContextWithOption<ResolvedAllowMochaCallOption>) {
        const { allow } = context.options[0];
        const allowedCalls = allow.map(normalizeAllowedCall);
        const state = { suiteCallbacks: new WeakSet<Rule.Node>(), handled: new WeakSet<Rule.Node>() };

        function isAllowedCall(node: Readonly<CallExpression>): boolean {
            const calleeWithParent = { ...node.callee, parent: node };
            const path = reformatLastPathSegmentWithCallExpressions(
                extractMemberExpressionPath(context.sourceCode, calleeWithParent),
                1
            );

            return isConstantPath(path) &&
                allowedCalls.some(function (allowedCall) {
                    return isSamePath(path, allowedCall);
                });
        }

        function isAllowedCallMemberExpression(node: Readonly<MemberExpression>): boolean {
            return node.parent.type === 'CallExpression' && node.parent.callee === node && isAllowedCall(node.parent);
        }

        function handleCallExpressionInSuite(node: Readonly<CallExpression>): void {
            if (
                isNestedInSuiteBlock(node, state.suiteCallbacks) &&
                !isSuiteConfigCall(node) &&
                !isAllowedCall(node)
            ) {
                reportCallExpression(context, node, state.handled);
            }
        }

        return createMochaVisitors(context, {
            suiteCallback(visitorContext) {
                state.suiteCallbacks.add(visitorContext.node);
            },

            nonMochaCallExpression(node) {
                handleCallExpressionInSuite(node);
            },

            nonMochaMemberExpression(node) {
                if (
                    isNestedInSuiteBlock(node, state.suiteCallbacks) &&
                    !isSuiteConfigCall(node.parent) &&
                    !isAllowedCallMemberExpression(node)
                ) {
                    reportMemberExpression(context, node, state.handled);
                }
            }
        });
    }
};
