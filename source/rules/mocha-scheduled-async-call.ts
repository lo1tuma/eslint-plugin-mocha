import type { SourceCode } from 'eslint';
import { extractMemberExpressionPath, isConstantPath } from '../ast/member-expression.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import type { TraversableNode } from '../ast/visit-child-nodes.ts';
import { stripCallExpressions } from '../mocha/name-details.ts';

type CallExpression = Extract<TraversableNode, { readonly type: 'CallExpression'; }>;

const knownScheduledAsyncMethods = new Set([
    'setImmediate',
    'setInterval',
    'setTimeout',
    'queueMicrotask',
    'process.nextTick',
    'global.setImmediate',
    'global.setInterval',
    'global.setTimeout',
    'global.queueMicrotask',
    'globalThis.setImmediate',
    'globalThis.setInterval',
    'globalThis.setTimeout',
    'globalThis.queueMicrotask',
    'window.setInterval',
    'window.setTimeout',
    'window.queueMicrotask'
]);

export function isScheduledAsyncCall(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<CallExpression>,
    allowedAsyncMethods: ReadonlySet<string>
): boolean {
    const path = extractMemberExpressionPath(sourceCode, asRuleNode(node.callee));

    if (!isConstantPath(path)) {
        return false;
    }

    const calledMethod = stripCallExpressions(path).join('.');

    return knownScheduledAsyncMethods.has(calledMethod) && !allowedAsyncMethods.has(calledMethod);
}
