import type { Rule, Scope, SourceCode } from 'eslint';
import { asRuleNode } from './rule-node.ts';

export function expectUpperScope(scope: Readonly<Scope.Scope>): Scope.Scope {
    if (scope.upper === null) {
        throw new TypeError(`Expected ${scope.type} scope to have an upper scope.`);
    }

    return scope.upper;
}

export function isTopLevelScope(scope: Readonly<Scope.Scope>): boolean {
    return scope.variableScope.block.type === 'Program';
}

export function findThisOwner(sourceCode: Readonly<SourceCode>, node: Readonly<Rule.Node>): Rule.Node {
    let scope = sourceCode.getScope(node).variableScope;

    while (scope.block.type === 'ArrowFunctionExpression') {
        scope = expectUpperScope(scope).variableScope;
    }

    return asRuleNode(scope.block);
}
