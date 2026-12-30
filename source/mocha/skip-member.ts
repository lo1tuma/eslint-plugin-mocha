import type { SourceCode } from 'eslint';
import {
    type CallExpression,
    isCallExpression,
    isFunction,
    isIdentifier,
    isLiteral,
    isMemberExpression,
    type MemberExpression
} from '../ast/node-types.ts';
import { type TraversableNode, visitChildNodes } from '../ast/visit-child-nodes.ts';

export type SkipMember = Extract<CallExpression['callee'], { readonly type: 'MemberExpression'; }>;

function isNamedSkipProperty(property: Readonly<MemberExpression['property']>): boolean {
    return isIdentifier(property) && property.name === 'skip';
}

function isLiteralSkipProperty(property: Readonly<MemberExpression['property']>): boolean {
    return isLiteral(property) && property.value === 'skip';
}

export function isSkipMember(callee: Readonly<CallExpression['callee']>): callee is SkipMember {
    if (!isMemberExpression(callee)) {
        return false;
    }

    const { property } = callee;

    return !callee.computed && isNamedSkipProperty(property) ||
        callee.computed && isLiteralSkipProperty(property);
}

export function isThisSkipCall(node: Readonly<TraversableNode>): node is CallExpression {
    return isCallExpression(node) && isSkipMember(node.callee) && node.callee.object.type === 'ThisExpression';
}

export function visitThisSkipCalls(
    sourceCode: Readonly<SourceCode>,
    node: TraversableNode,
    visitor: (callExpression: Readonly<CallExpression>) => void
): void {
    if (isThisSkipCall(node)) {
        visitor(node);
    }

    if (isFunction(node) && node.type !== 'ArrowFunctionExpression') {
        return;
    }

    visitChildNodes(sourceCode, node, function (childNode) {
        visitThisSkipCalls(sourceCode, childNode, visitor);
    });
}
