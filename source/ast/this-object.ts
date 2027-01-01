import type { Rule, SourceCode } from 'eslint';
import { getParentNode } from './node-types.ts';
import { asRuleNode } from './rule-node.ts';
import { findThisOwner } from './scope.ts';

function findObjectOfThis(sourceCode: Readonly<SourceCode>, node: Readonly<Rule.Node>): Rule.Node {
    const owner = findThisOwner(sourceCode, node);
    if (owner.type !== 'FunctionExpression' || getParentNode(owner).type !== 'Property') {
        return node;
    }
    const object = getParentNode(getParentNode(owner));
    const parent = getParentNode(object);
    return parent.type === 'VariableDeclarator' ? asRuleNode(parent.id) : object;
}

export function resolveThisObject(sourceCode: Readonly<SourceCode>, node: Readonly<Rule.Node>): Rule.Node {
    return node.type === 'ThisExpression' ? findObjectOfThis(sourceCode, node) : node;
}
