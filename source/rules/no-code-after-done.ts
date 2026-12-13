import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, SourceCode } from 'eslint';
import { type BlockStatement, getParentNode, isFunction } from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { collectCodeAfterCallbackHandlingNodes } from '../callback-handling-paths.ts';
import { createTrackedCallbackVisitors, type TrackedCallbackFunction } from './callback-tracking.ts';

function getPrecedingStatement(node: Rule.Node, body: Pick<BlockStatement, 'body'>): Rule.Node | null {
    const parent = getParentNode(node);
    if (Object.is(parent, body)) {
        const index = body.body.findIndex(function (member) {
            return Object.is(member, node);
        });
        const preceding = body.body[index - 1];
        return preceding === undefined ? null : asRuleNode(preceding);
    }

    return parent.type === 'Program' || isFunction(parent) ? null : getPrecedingStatement(parent, body);
}

function getBranchCompletion(branch: Readonly<Rule.Node>): Rule.Node | null {
    if (
        branch.type !== 'IfStatement' || branch.alternate !== null || branch.test.type !== 'Identifier' ||
        branch.consequent.type !== 'BlockStatement' || branch.consequent.body.length !== 1
    ) {
        return null;
    }

    const [ completion ] = branch.consequent.body;
    return completion === undefined ? null : asRuleNode(completion);
}

function isBoundCallbackCall(
    sourceCode: Readonly<SourceCode>,
    completion: Readonly<Rule.Node>,
    callback: Readonly<Rule.Node>,
    parameterName: string
): boolean {
    if (completion.type !== 'ExpressionStatement' || completion.expression.type !== 'CallExpression') {
        return false;
    }

    const { callee, optional } = completion.expression;
    return !optional && callee.type === 'Identifier' && callee.name === parameterName &&
        findVariable(sourceCode.getScope(completion), callee.name) ===
            findVariable(sourceCode.getScope(callback), parameterName);
}

function passesBranchError(
    sourceCode: Readonly<SourceCode>,
    branch: Readonly<Rule.Node>,
    completion: Readonly<Rule.Node>
): boolean {
    if (
        branch.type !== 'IfStatement' || branch.test.type !== 'Identifier' ||
        completion.type !== 'ExpressionStatement' || completion.expression.type !== 'CallExpression'
    ) {
        return false;
    }

    const { arguments: args } = completion.expression;
    const [ error ] = args;
    return args.length === 1 && error?.type === 'Identifier' && error.name === branch.test.name &&
        findVariable(sourceCode.getScope(completion), error.name) ===
            findVariable(sourceCode.getScope(branch), branch.test.name);
}

function suggestReturningAfterError(
    context: Readonly<Rule.RuleContext>,
    tracked: Readonly<TrackedCallbackFunction>,
    node: Rule.Node
): NonNullable<Rule.ReportDescriptor['suggest']> {
    const parameter = tracked.callbackNode;
    if (parameter?.type !== 'Identifier') {
        return [];
    }

    const callback = getParentNode(parameter);
    if (!isFunction(callback) || callback.body.type !== 'BlockStatement') {
        return [];
    }

    const branch = getPrecedingStatement(node, callback.body);
    const completion = branch === null ? null : getBranchCompletion(branch);
    const { sourceCode } = context;
    if (
        branch === null || completion === null ||
        !isBoundCallbackCall(sourceCode, completion, callback, parameter.name) ||
        !passesBranchError(sourceCode, branch, completion)
    ) {
        return [];
    }

    return [ {
        messageId: 'returnAfterReportingError',
        fix(fixer) {
            return fixer.insertTextAfter(completion, '\nreturn;');
        }
    } ];
}

function reportCodeAfterDone(
    context: Readonly<Rule.RuleContext>,
    trackedFunction: Readonly<TrackedCallbackFunction>
): void {
    const reportedNodes = collectCodeAfterCallbackHandlingNodes({
        callbackBinding: trackedFunction.callbackBinding,
        codePath: trackedFunction.codePath,
        operationsBySegmentId: trackedFunction.operationsBySegmentId,
        sourceCode: context.sourceCode
    });

    for (const node of reportedNodes) {
        context.report({
            node,
            messageId: 'unexpectedCodeAfterDone',
            suggest: node === reportedNodes[0] ? suggestReturningAfterError(context, trackedFunction, node) : []
        });
    }
}

export const noCodeAfterDoneRule: Readonly<Rule.RuleModule> = {
    meta: {
        type: 'problem',
        docs: {
            description: 'Disallow executing code after calling a Mocha callback',
            recommended: true,
            url: 'https://github.com/lo1tuma/eslint-plugin-mocha/blob/main/documentation/rules/no-code-after-done.md'
        },
        hasSuggestions: true,
        schema: [],
        messages: {
            returnAfterReportingError: 'Return after reporting the error.',
            unexpectedCodeAfterDone: 'Do not execute code after calling the Mocha callback'
        },
        languages: [ 'js/js' ]
    },
    create(context) {
        return createTrackedCallbackVisitors(context, {
            ignorePending: false,
            includeInheritedCallbackBinding: true,
            onTrackedFunctionEnd(trackedFunction) {
                reportCodeAfterDone(context, trackedFunction);
            },
            trackHandledCallbackArguments: false
        });
    }
};
