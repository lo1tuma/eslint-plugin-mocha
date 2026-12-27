import type { Rule } from 'eslint';
import { getAllNames } from '../mocha/all-name-details.ts';
import type { MochaInterface } from '../mocha/descriptors.ts';
import type { NameDetails } from '../mocha/name-details.ts';
import { resolveAliasedReferences } from './alias-references.ts';
import { findGlobalReferencesByName } from './find-global-references.ts';
import { findImportReferencesByName } from './find-import-references.ts';
import {
    recognizeMochaCalls,
    type ResolvedReferenceWithNameDetails as RecognizedMochaCall
} from './recognize-mocha-calls.ts';

export type ResolvedReferenceWithNameDetails = RecognizedMochaCall;

type SplitCustomNames = {
    readonly require: readonly NameDetails[];
    readonly globals: readonly NameDetails[];
};

function splitCustomNamesByInterface(customNames: readonly NameDetails[]): Readonly<SplitCustomNames> {
    return {
        require: customNames.filter(function (nameDetails) {
            return nameDetails.interface === 'require';
        }),
        globals: customNames.filter(function (nameDetails) {
            return nameDetails.interface !== 'require';
        })
    };
}

export function findMochaVariableCalls(
    context: Readonly<Rule.RuleContext>,
    customNames: readonly NameDetails[],
    interfaceToUse: MochaInterface,
    includeAllInterfaces: boolean
): readonly ResolvedReferenceWithNameDetails[] {
    const { sourceCode } = context;
    const builtinNames = getAllNames([], interfaceToUse, includeAllInterfaces);
    const builtinReferences = interfaceToUse === 'require'
        ? findImportReferencesByName(context, builtinNames, 'mocha')
        : findGlobalReferencesByName(context, builtinNames);
    const customNamesByInterface = splitCustomNamesByInterface(customNames);
    const customRequireReferences = findImportReferencesByName(
        context,
        customNamesByInterface.require,
        null
    );
    const customGlobalReferences = findGlobalReferencesByName(context, customNamesByInterface.globals);

    const resolvedReferences = resolveAliasedReferences(sourceCode, [
        ...builtinReferences,
        ...customRequireReferences,
        ...customGlobalReferences
    ]);

    return recognizeMochaCalls(resolvedReferences, [ ...builtinNames, ...customNames ]);
}
