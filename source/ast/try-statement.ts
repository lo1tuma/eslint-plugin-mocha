import type { Rule } from 'eslint';
import { getParentNode, isFunction } from './node-types.ts';
import { asRuleNode } from './rule-node.ts';

type TryStatement = Extract<Rule.Node, { readonly type: 'TryStatement'; }>;

export function isTryStatement(node: Rule.Node | undefined): node is TryStatement {
    return node?.type === 'TryStatement';
}

export function isFinalizer(node: Rule.Node): boolean {
    const parent = node.type === 'BlockStatement' ? getParentNode(node) : undefined;
    return isTryStatement(parent) && Object.is(parent.finalizer, node);
}

export function isExceptionHandler(node: Rule.Node): boolean {
    return node.type === 'CatchClause' || isFinalizer(node);
}

function getHandlerOfTryPart(statement: Readonly<TryStatement>, part: Rule.Node): Rule.Node | null {
    const parts = [ statement.block, statement.handler, statement.finalizer ];
    const position = parts.findIndex(function (candidate) {
        return Object.is(candidate, part);
    });
    const handler = parts.slice(position + 1).find(Boolean);
    return handler === undefined || handler === null ? null : asRuleNode(handler);
}

export function findExceptionHandler(node: Rule.Node): Rule.Node | null {
    if (isFunction(node)) {
        return null;
    }
    const parent = getParentNode(node);
    const handler = isTryStatement(parent) ? getHandlerOfTryPart(parent, node) : null;
    return handler ?? findExceptionHandler(parent);
}

export function countEnclosingFinalizers(node: Rule.Node): number {
    if (isFunction(node)) {
        return 0;
    }
    return countEnclosingFinalizers(getParentNode(node)) + Number(isFinalizer(node));
}
