import { findVariable } from '@eslint-community/eslint-utils';
import type { SourceCode } from 'eslint';
import { asRuleNode } from './rule-node.ts';
import type { TraversableNode } from './visit-child-nodes.ts';

export const promiseMethodNames: ReadonlySet<string> = new Set([ 'then', 'catch', 'finally' ]);

function isPromiseConstructor(sourceCode: Readonly<SourceCode>, node: Readonly<TraversableNode>): boolean {
    return node.type === 'Identifier' && node.name === 'Promise' &&
        (findVariable(sourceCode.getScope(asRuleNode(node)), node.name)?.defs.length ?? 0) === 0;
}

type NamedMember = Readonly<
    Extract<TraversableNode, { readonly type: 'MemberExpression'; }> & {
        readonly property: { readonly type: 'Identifier'; readonly name: string; };
    }
>;

function isNamedMember(node: Readonly<TraversableNode>): node is NamedMember {
    return node.type === 'MemberExpression' && !node.optional && !node.computed &&
        node.property.type === 'Identifier';
}

function isPromiseFactory(name: string): boolean {
    return name === 'resolve' || name === 'reject';
}

function isKnownPromiseMethod(
    sourceCode: Readonly<SourceCode>,
    member: Readonly<NamedMember>
): boolean {
    const { object, property } = member;
    if (isPromiseFactory(property.name)) {
        return isPromiseConstructor(sourceCode, object);
    }
    return promiseMethodNames.has(property.name) && isKnownPromiseChain(sourceCode, object);
}

export function isKnownPromiseChain(sourceCode: Readonly<SourceCode>, node: Readonly<TraversableNode>): boolean {
    if (node.type === 'NewExpression') {
        return isPromiseConstructor(sourceCode, node.callee);
    }

    if (node.type !== 'CallExpression' || node.optional || !isNamedMember(node.callee)) {
        return false;
    }

    return isKnownPromiseMethod(sourceCode, node.callee);
}
