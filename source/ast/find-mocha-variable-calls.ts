/* eslint-disable import/max-dependencies -- needs to be refactored */
import type { Rule } from 'eslint';
import { flatMapWithArgs, reduceWithArgs } from '../list.ts';
import { getAllNames } from '../mocha/all-name-details.ts';
import type { MochaInterface } from '../mocha/descriptors.ts';
import { type NameDetails, reformatLastPathSegmentWithCallExpressions } from '../mocha/name-details.ts';
import { isSamePath } from '../mocha/path.ts';
import { resolveAliasedReferences } from './alias-references.ts';
import { findGlobalReferencesByName } from './find-global-references.ts';
import { findImportReferencesByName } from './find-import-references.ts';
import { type DynamicPath, isConstantPath } from './member-expression.ts';
import { type CallExpression, isCallExpression, isMemberExpression } from './node-types.ts';
import type { ResolvedReference } from './resolved-reference.ts';

type CallResolvedReference = ResolvedReference & {
    readonly node: CallExpression;
};

function addReferenceToResults(
    results: readonly CallResolvedReference[],
    matchingReference: Readonly<CallResolvedReference>
): readonly CallResolvedReference[] {
    return [ ...results, matchingReference ];
}

type CallExpressionDetails = { readonly node: CallExpression; readonly amountOfCallExpressions: number; };

function getCallDetails(reference: Readonly<CallResolvedReference>): Readonly<CallExpressionDetails> {
    let { node } = reference;
    let count = 0;

    while (node.parent.type === 'CallExpression' && node.parent.callee === node) {
        node = node.parent;
        count += 1;
    }

    return { node, amountOfCallExpressions: count };
}

function shouldProcessReference(
    results: readonly CallResolvedReference[],
    reference: Readonly<ResolvedReference>
): readonly CallResolvedReference[] {
    if (!isCallExpression(reference.node)) {
        return results;
    }

    const callReference: CallResolvedReference = {
        ...reference,
        node: reference.node
    };
    const { node: newNode, amountOfCallExpressions } = getCallDetails(callReference);
    return addReferenceToResults(results, {
        ...callReference,
        node: newNode,
        resolvedPath: reformatLastPathSegmentWithCallExpressions(
            reference.resolvedPath,
            amountOfCallExpressions
        )
    });
}

function findMatchingNameDetails(
    pathToMatch: DynamicPath,
    names: readonly NameDetails[]
): Readonly<NameDetails | null> {
    for (const nameDetails of names) {
        if (isSamePath(pathToMatch, nameDetails.normalizedPath)) {
            return nameDetails;
        }
    }

    return null;
}

export type ResolvedReferenceWithNameDetails = ResolvedReference & {
    readonly nameDetails: NameDetails;
    readonly name: string;
    readonly node: CallExpression;
};

function getReceiverCall(reference: Readonly<CallResolvedReference>): Readonly<CallResolvedReference> | null {
    const { callee } = reference.node;
    if (!isMemberExpression(callee) || !isCallExpression(callee.object)) {
        return null;
    }

    return {
        node: callee.object,
        path: reference.path.slice(0, -1),
        resolvedPath: reference.resolvedPath.slice(0, -1)
    };
}

function findChainedConfig(
    reference: Readonly<CallResolvedReference>,
    receiver: Readonly<ResolvedReferenceWithNameDetails> | undefined,
    names: readonly NameDetails[]
): Readonly<NameDetails> | null {
    if (typeof receiver?.nameDetails.config !== 'string') {
        return null;
    }

    const configPath = [ ...receiver.nameDetails.normalizedPath.slice(0, -1), ...reference.resolvedPath.slice(-1) ];
    const nameDetails = findMatchingNameDetails(configPath, names);

    return nameDetails?.config === null ? null : nameDetails;
}

function findRecognizedCalls(
    reference: Readonly<CallResolvedReference>,
    names: readonly NameDetails[]
): readonly ResolvedReferenceWithNameDetails[] {
    const nameDetails = findMatchingNameDetails(reference.resolvedPath, names);
    const name = reference.resolvedPath.join('.');
    if (nameDetails?.config === null) {
        return [ { ...reference, nameDetails, name } ];
    }

    const receiver = getReceiverCall(reference);
    const receiverCalls = receiver === null ? [] : findRecognizedCalls(receiver, names);
    const config = nameDetails ?? findChainedConfig(reference, receiverCalls[0], names);

    return config === null ? [] : [ { ...reference, nameDetails: config, name }, ...receiverCalls ];
}

function isResultWithConstantPath(result: Readonly<ResolvedReference>): boolean {
    return isConstantPath(result.path);
}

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

    const constantResolvedReferences = reduceWithArgs(resolvedReferences, shouldProcessReference, []);

    const filteredReferences = constantResolvedReferences.filter(isResultWithConstantPath);

    return flatMapWithArgs(filteredReferences, findRecognizedCalls, [ ...builtinNames, ...customNames ]);
}
