import type { Scope } from 'eslint';

export function expectUpperScope(scope: Readonly<Scope.Scope>): Scope.Scope {
    if (scope.upper === null) {
        throw new TypeError(`Expected ${scope.type} scope to have an upper scope.`);
    }

    return scope.upper;
}

export function isTopLevelScope(scope: Readonly<Scope.Scope>): boolean {
    return scope.variableScope.block.type === 'Program';
}
