import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, SourceCode } from 'eslint';
import { type BlockStatement, getParentNode, isFunction } from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import type { TraversableNode } from '../ast/visit-child-nodes.ts';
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

type ErrorBranch = {
    readonly node: Rule.Node;
    readonly error: string;
    readonly completion: Rule.Node;
};

function singleStatement(block: Readonly<BlockStatement['body']>): Rule.Node | null {
    const [ only ] = block;
    return only !== undefined && block.length === 1 ? asRuleNode(only) : null;
}

function getSingleBranchStatement(branch: Readonly<TraversableNode>): Rule.Node | null {
    return branch.type === 'BlockStatement' ? singleStatement(branch.body) : null;
}

function readErrorBranch(branch: Readonly<Rule.Node> | null): ErrorBranch | null {
    if (branch?.type !== 'IfStatement' || branch.alternate !== null || branch.test.type !== 'Identifier') {
        return null;
    }
    const completion = getSingleBranchStatement(branch.consequent);
    return completion === null ? null : { node: branch, error: branch.test.name, completion };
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
    if (optional || callee.type !== 'Identifier' || callee.name !== parameterName) {
        return false;
    }
    const binding = findVariable(sourceCode.getScope(completion), callee.name);
    return binding === findVariable(sourceCode.getScope(callback), parameterName);
}

function isNamedError(argument: Readonly<TraversableNode> | undefined, error: string): boolean {
    return argument?.type === 'Identifier' && argument.name === error;
}

function passesBranchError(source: Readonly<SourceCode>, branch: Readonly<ErrorBranch>): boolean {
    const { completion, error, node } = branch;
    if (completion.type !== 'ExpressionStatement' || completion.expression.type !== 'CallExpression') {
        return false;
    }
    const { arguments: args } = completion.expression;
    const [ argument ] = args;
    if (args.length !== 1 || !isNamedError(argument, error)) {
        return false;
    }
    const binding = findVariable(source.getScope(completion), error);
    return binding === findVariable(source.getScope(node), error);
}

function matchesErrorBranch(
    source: Readonly<SourceCode>,
    branch: Readonly<ErrorBranch>,
    callback: Readonly<Rule.Node>,
    name: string
): boolean {
    return passesBranchError(source, branch) && isBoundCallbackCall(source, branch.completion, callback, name);
}

function followsErrorBranch(
    source: Readonly<SourceCode>,
    parameter: Rule.Node,
    later: Rule.Node
): ErrorBranch | null {
    if (parameter.type !== 'Identifier') {
        return null;
    }
    const callback = getParentNode(parameter);
    if (!isFunction(callback) || callback.body.type !== 'BlockStatement') {
        return null;
    }
    const branch = readErrorBranch(getPrecedingStatement(later, callback.body));
    if (branch === null) {
        return null;
    }
    return matchesErrorBranch(source, branch, callback, parameter.name) ? branch : null;
}

function suggestReturningAfterError(
    context: Readonly<Rule.RuleContext>,
    tracked: Readonly<TrackedCallbackFunction>,
    node: Rule.Node
): NonNullable<Rule.ReportDescriptor['suggest']> {
    const parameter = tracked.callbackNode;
    const branch = parameter === undefined ? null : followsErrorBranch(context.sourceCode, parameter, node);
    if (branch === null) {
        return [];
    }

    return [ {
        messageId: 'returnAfterReportingError',
        fix(fixer) {
            return fixer.insertTextAfter(branch.completion, '\nreturn;');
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
