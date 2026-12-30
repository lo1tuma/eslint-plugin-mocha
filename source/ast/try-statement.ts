import type { Rule } from 'eslint';
import { getParentNode, isFunction } from './node-types.ts';
import { asRuleNode } from './rule-node.ts';

type TryStatement = Extract<Rule.Node, { readonly type: 'TryStatement'; }>;

export function isTryStatement(node: Rule.Node): node is TryStatement {
    return node.type === 'TryStatement';
}

export function isFinalizer(node: Rule.Node): boolean {
    const parent = getParentNode(node);
    return isTryStatement(parent) && Object.is(parent.finalizer, node);
}

export function isExceptionHandler(node: Rule.Node): boolean {
    return node.type === 'CatchClause' || isFinalizer(node);
}

function getHandlerOfTryPart(statement: Readonly<TryStatement>, part: Rule.Node): Rule.Node | undefined {
    const parts = [ statement.block, statement.handler, statement.finalizer ];
    const position = parts.findIndex(function (candidate) {
        return Object.is(candidate, part);
    });
    const [ handler ] = parts.slice(position + 1).flatMap(function (candidate) {
        return candidate ?? [];
    });
    return handler === undefined ? undefined : asRuleNode(handler);
}

export function findExceptionHandler(node: Rule.Node): Rule.Node | null {
    if (isFunction(node)) {
        return null;
    }
    const parent = getParentNode(node);
    const handler = isTryStatement(parent) ? getHandlerOfTryPart(parent, node) : undefined;
    return handler ?? findExceptionHandler(parent);
}

export function countEnclosingFinalizers(node: Rule.Node): number {
    if (isFunction(node)) {
        return 0;
    }
    return countEnclosingFinalizers(getParentNode(node)) + Number(isFinalizer(node));
}
