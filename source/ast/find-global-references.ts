import type { Rule, Scope, SourceCode } from 'eslint';
import { filterWithArgs, flatMapWithArgs, mapWithArgs } from '../list.ts';
import type { NameDetails } from '../mocha/name-details.ts';
import { getUniqueBaseNames } from '../mocha/path.ts';
import { initialReferenceToResolvedReference, type ResolvedReference } from './resolved-reference.ts';

function matchIdentifierName(reference: Readonly<Scope.Reference>, nameToMatch: string): boolean {
    return reference.identifier.name === nameToMatch;
}

function findGlobalVariableReferences(globalScope: Readonly<Scope.Scope>, name: string): readonly Scope.Reference[] {
    const variable = globalScope.set.get(name);

    if (variable?.defs.length === 0) {
        return variable.references;
    }

    return filterWithArgs(globalScope.through, matchIdentifierName, name);
}

function resolveGlobalReferencesByBaseName(
    baseName: string,
    globalScope: Readonly<Scope.Scope>,
    sourceCode: Readonly<SourceCode>
): readonly ResolvedReference[] {
    const referencesByName = findGlobalVariableReferences(globalScope, baseName);
    return mapWithArgs(referencesByName, initialReferenceToResolvedReference, sourceCode);
}

export function findGlobalReferencesByName(
    context: Readonly<Rule.RuleContext>,
    names: readonly NameDetails[]
): readonly ResolvedReference[] {
    const { sourceCode } = context;
    const { globalScope } = sourceCode.scopeManager;

    if (globalScope === null || names.length === 0) {
        return [];
    }

    const baseNames = getUniqueBaseNames(names);
    return flatMapWithArgs(baseNames, resolveGlobalReferencesByBaseName, globalScope, sourceCode);
}
