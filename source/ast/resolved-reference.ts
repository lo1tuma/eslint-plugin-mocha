import type { Rule, Scope, SourceCode } from 'eslint';
import { type DynamicPath, extractMemberExpressionPath } from './member-expression.ts';
import { getParentNode } from './node-types.ts';
import { asRuleNode } from './rule-node.ts';

export type Reference = {
    readonly node: Rule.Node;
    readonly path: DynamicPath;
};

export type ResolvedReference = {
    readonly node: Rule.Node;
    readonly path: DynamicPath;
    readonly resolvedPath: DynamicPath;
};

function getNextReferenceNode(node: Rule.Node): Rule.Node | null {
    const parent = getParentNode(node);

    if (parent.type === 'MemberExpression') {
        return parent;
    }
    if (parent.type !== 'CallExpression' || !Object.is(parent.callee, node)) {
        return null;
    }

    const grandparent = getParentNode(parent);

    return grandparent.type === 'MemberExpression' && Object.is(grandparent.object, parent) ? grandparent : null;
}

export function findParentNodeAndPathForIdentifier(sourceCode: SourceCode, node: Rule.Node): Reference {
    let currentNode = node;
    let nextReferenceNode = getNextReferenceNode(currentNode);

    while (nextReferenceNode !== null) {
        currentNode = nextReferenceNode;
        nextReferenceNode = getNextReferenceNode(currentNode);
    }

    const parent = getParentNode(currentNode);
    const isArgument = parent.type === 'CallExpression' && !Object.is(parent.callee, currentNode);

    return { node: isArgument ? currentNode : parent, path: extractMemberExpressionPath(sourceCode, currentNode) };
}

export function initialReferenceToResolvedReference(
    reference: Scope.Reference,
    sourceCode: SourceCode
): Readonly<ResolvedReference> {
    const { node, path } = findParentNodeAndPathForIdentifier(sourceCode, asRuleNode(reference.identifier));
    return { node, path, resolvedPath: path };
}
