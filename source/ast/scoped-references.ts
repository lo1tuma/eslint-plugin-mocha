import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, Scope, SourceCode } from 'eslint';
import { expectNodeRange } from './node-location.ts';

type SourceRange = Readonly<ReturnType<typeof expectNodeRange>>;

export function isWithinRange(node: Readonly<Parameters<typeof expectNodeRange>[0]>, range: SourceRange): boolean {
    const [ offset ] = expectNodeRange(node);
    const [ start, end ] = range;
    return start <= offset && offset < end;
}

export function getReferencesInRange(
    sourceCode: Readonly<SourceCode>,
    range: SourceRange
): readonly Readonly<Scope.Reference>[] {
    return sourceCode.scopeManager.scopes.flatMap(function (scope) {
        return scope.references.filter(function (reference) {
            return isWithinRange(reference.identifier, range);
        });
    });
}

export function retainsReferenceBinding(
    sourceCode: Readonly<SourceCode>,
    reference: Readonly<Scope.Reference>,
    destination: Readonly<Rule.Node>
): boolean {
    return Object.is(findVariable(sourceCode.getScope(destination), reference.identifier.name), reference.resolved);
}
