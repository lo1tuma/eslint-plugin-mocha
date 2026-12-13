import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, Scope, SourceCode } from 'eslint';
import type { Comment as EstreeComment } from 'estree';
import { createMochaVisitors, type VisitorContext } from '../ast/mocha-visitors.ts';
import { expectNodeRange } from '../ast/node-location.ts';
import {
    type AnyFunction,
    expectCallExpression,
    expectMemberExpression,
    getParentNode,
    isFunction,
    isIdentifier,
    isLiteral,
    isMemberExpression,
    type MemberExpression
} from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { type TraversableNode, visitChildNodes } from '../ast/visit-child-nodes.ts';
import { getRuleOption, type InferSchemaOption } from '../rule-options.ts';

const optionSchema = {
    type: 'object',
    properties: {
        allowSkippedWithComment: {
            type: 'boolean'
        }
    },
    additionalProperties: false
} as const;

type Option = InferSchemaOption<typeof optionSchema>;
type ResolvedOption = Option & { readonly allowSkippedWithComment: boolean; };
type PendingRuleConfiguration = {
    readonly allowSkippedWithComment: boolean;
};
type CallExpression = Readonly<Extract<TraversableNode, { readonly type: 'CallExpression'; }>>;
type RemovablePendingCallee = Extract<CallExpression['callee'], { readonly type: 'Identifier'; }> | PendingMemberCallee;
type RemovablePendingCallExpression = CallExpression & { readonly callee: RemovablePendingCallee; };
type LocationRange = {
    readonly start: { readonly line: number; };
    readonly end: { readonly line: number; };
};

const defaultOption: ResolvedOption = {
    allowSkippedWithComment: false
};

type PendingMemberCallee = Extract<CallExpression['callee'], { readonly type: 'MemberExpression'; }>;
type Locatable = {
    readonly loc?: LocationRange | null | undefined;
};
type KnownLocation = Locatable & {
    readonly loc: NonNullable<Locatable['loc']>;
};
type KnownLocationComment = EstreeComment & KnownLocation;

function isCallbackMissing(node: CallExpression): boolean {
    const [ firstArgument ] = node.arguments;
    return firstArgument?.type === 'Literal' && node.arguments.length === 1;
}

function isNamedSkipProperty(property: Readonly<MemberExpression['property']>): boolean {
    return isIdentifier(property) && property.name === 'skip';
}

function isLiteralSkipProperty(property: Readonly<MemberExpression['property']>): boolean {
    return isLiteral(property) && property.value === 'skip';
}

function isPendingMemberExpression(
    callee: Readonly<CallExpression['callee']>
): callee is Extract<CallExpression['callee'], { readonly type: 'MemberExpression'; }> {
    if (!isMemberExpression(callee)) {
        return false;
    }

    const { property } = callee;

    return !callee.computed && isNamedSkipProperty(property) ||
        callee.computed && isLiteralSkipProperty(property);
}

function isThisSkipMemberExpression(
    callee: Readonly<CallExpression['callee']>
): callee is Extract<CallExpression['callee'], { readonly type: 'MemberExpression'; }> {
    return isPendingMemberExpression(callee) && callee.object.type === 'ThisExpression';
}

function isThisSkipCall(node: Readonly<CallExpression>): boolean {
    return isThisSkipMemberExpression(node.callee);
}

function fixPendingMemberExpression(
    fixer: Rule.RuleFixer,
    sourceCode: Readonly<SourceCode>,
    callee: Readonly<PendingMemberCallee>
): Readonly<Rule.Fix> {
    const { object } = callee;
    const range = expectNodeRange(callee);

    return fixer.replaceTextRange(range, sourceCode.getText(object));
}

function fixPendingTest(
    fixer: Rule.RuleFixer,
    sourceCode: Readonly<SourceCode>,
    node: Readonly<RemovablePendingCallExpression>
): Readonly<Rule.Fix> {
    if (isIdentifier(node.callee)) {
        return fixer.replaceText(node.callee, node.callee.name.slice(1));
    }

    return fixPendingMemberExpression(fixer, sourceCode, expectMemberExpression(asRuleNode(node.callee)));
}

function hasKnownLocation(
    value: Locatable
): value is KnownLocation {
    return value.loc !== undefined && value.loc !== null;
}

function isAdjacentToComment(comment: EstreeComment, node: Readonly<Rule.Node>): boolean {
    return hasKnownLocation(comment) &&
        hasKnownLocation(node) &&
        node.loc.start.line - comment.loc.end.line <= 1;
}

function isStandaloneLeadingComment(sourceCode: Readonly<SourceCode>, comment: KnownLocationComment): boolean {
    const tokenBeforeComment = sourceCode.getTokenBefore(comment, { includeComments: true });

    return tokenBeforeComment === null ||
        !hasKnownLocation(tokenBeforeComment) ||
        tokenBeforeComment.loc.end.line < comment.loc.start.line;
}

function hasAdjacentLeadingComment(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<Rule.Node>
): boolean {
    const lastComment = sourceCode.getCommentsBefore(node).at(-1);

    return lastComment !== undefined &&
        hasKnownLocation(lastComment) &&
        isAdjacentToComment(lastComment, node) &&
        isStandaloneLeadingComment(sourceCode, lastComment);
}

function shouldAllowSkippedWithComment(
    context: Readonly<Rule.RuleContext>,
    node: Readonly<CallExpression>,
    configuration: Readonly<PendingRuleConfiguration>
): boolean {
    return configuration.allowSkippedWithComment &&
        hasAdjacentLeadingComment(context.sourceCode, asRuleNode(node));
}

function isGlobalName(scope: Readonly<Scope.Scope>, name: string): boolean {
    const variable = findVariable(scope, name);

    return variable === null || variable.defs.length === 0;
}

function canRemovePendingModifier(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<CallExpression>,
    resolvedName: string | null
): node is Readonly<RemovablePendingCallExpression> {
    const { callee } = node;
    if (isIdentifier(callee)) {
        const scope = sourceCode.getScope(node);
        return resolvedName === `${callee.name}()` &&
            callee.name.startsWith('x') &&
            isGlobalName(scope, callee.name) &&
            isGlobalName(scope, callee.name.slice(1));
    }

    return isPendingMemberExpression(callee) && !isThisSkipMemberExpression(callee);
}

function visitThisSkipCalls(
    sourceCode: Readonly<SourceCode>,
    node: TraversableNode,
    visitor: (callExpression: Readonly<CallExpression>) => void
): void {
    if (node.type === 'CallExpression' && isThisSkipCall(node)) {
        visitor(node);
    }

    if (isFunction(node) && node.type !== 'ArrowFunctionExpression') {
        return;
    }

    visitChildNodes(sourceCode, node, function (childNode) {
        visitThisSkipCalls(sourceCode, childNode, visitor);
    });
}

function reportSkipped(
    context: Readonly<Rule.RuleContext>,
    node: CallExpression,
    resolvedName: string | null,
    messageId: 'unexpectedPendingTest' | 'unexpectedSkippedTestWithoutComment'
): void {
    const nodeToReport = node.callee.type === 'MemberExpression' ? node.callee.property : node.callee;
    const reportDescriptor: Rule.ReportDescriptor = canRemovePendingModifier(context.sourceCode, node, resolvedName)
        ? {
            node: nodeToReport,
            messageId,
            suggest: [ {
                messageId: 'removePendingModifier' as const,
                fix(fixer: Rule.RuleFixer) {
                    return fixPendingTest(fixer, context.sourceCode, node);
                }
            } ]
        }
        : { node: nodeToReport, messageId };

    context.report(reportDescriptor);
}

function checkPendingTestCase(
    context: Readonly<Rule.RuleContext>,
    visitorContext: Readonly<VisitorContext>,
    configuration: Readonly<PendingRuleConfiguration>
): void {
    const node = expectCallExpression(visitorContext.node);

    if (isCallbackMissing(node)) {
        context.report({
            node,
            messageId: 'unexpectedPendingTest'
        });
    } else if (visitorContext.modifier === 'pending') {
        if (shouldAllowSkippedWithComment(context, node, configuration)) {
            return;
        }

        reportSkipped(
            context,
            node,
            visitorContext.name,
            configuration.allowSkippedWithComment ? 'unexpectedSkippedTestWithoutComment' : 'unexpectedPendingTest'
        );
    }
}

function checkPendingSuite(
    context: Readonly<Rule.RuleContext>,
    visitorContext: Readonly<VisitorContext>,
    configuration: Readonly<PendingRuleConfiguration>
): void {
    const node = expectCallExpression(visitorContext.node);

    if (visitorContext.modifier === 'pending') {
        if (shouldAllowSkippedWithComment(context, node, configuration)) {
            return;
        }

        reportSkipped(
            context,
            node,
            visitorContext.name,
            configuration.allowSkippedWithComment ? 'unexpectedSkippedTestWithoutComment' : 'unexpectedPendingTest'
        );
    }
}

function checkPendingCallback(
    context: Readonly<Rule.RuleContext>,
    callbackNode: Readonly<AnyFunction>,
    configuration: Readonly<PendingRuleConfiguration>
): void {
    const callbackParent = getParentNode(callbackNode);

    visitThisSkipCalls(context.sourceCode, callbackNode.body, function (thisSkipCall) {
        if (
            configuration.allowSkippedWithComment &&
            (hasAdjacentLeadingComment(context.sourceCode, asRuleNode(thisSkipCall)) ||
                hasAdjacentLeadingComment(context.sourceCode, callbackParent))
        ) {
            return;
        }

        reportSkipped(
            context,
            thisSkipCall,
            null,
            configuration.allowSkippedWithComment ? 'unexpectedSkippedTestWithoutComment' : 'unexpectedPendingTest'
        );
    });
}

export const noPendingTestsRule: Rule.RuleModule = {
    meta: {
        type: 'suggestion',
        docs: {
            description: 'Disallow pending tests',
            recommended: true,
            url: 'https://github.com/lo1tuma/eslint-plugin-mocha/blob/main/documentation/rules/no-pending-tests.md'
        },
        hasSuggestions: true,
        schema: [ optionSchema ],
        defaultOptions: [ defaultOption ],
        messages: {
            unexpectedPendingTest: 'Unexpected pending mocha test.',
            unexpectedSkippedTestWithoutComment: 'Unexpected skipped mocha test without a preceding comment.',
            removePendingModifier: 'Remove the pending modifier from this Mocha call.'
        },
        languages: [ 'js/js' ]
    },
    create(context) {
        const configuration = getRuleOption<ResolvedOption>(context);

        return createMochaVisitors(context, {
            testCase(visitorContext) {
                checkPendingTestCase(context, visitorContext, configuration);
            },

            suite(visitorContext) {
                checkPendingSuite(context, visitorContext, configuration);
            },

            anyTestEntityCallback(visitorContext) {
                checkPendingCallback(context, visitorContext.node, configuration);
            }
        });
    }
};
