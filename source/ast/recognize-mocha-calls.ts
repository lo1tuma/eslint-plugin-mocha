import { flatMapWithArgs } from '../list.ts';
import { type NameDetails, reformatLastPathSegmentWithCallExpressions } from '../mocha/name-details.ts';
import { isSamePath } from '../mocha/path.ts';
import { type DynamicPath, isConstantPath } from './member-expression.ts';
import { type CallExpression, isCallExpression, isMemberExpression } from './node-types.ts';
import type { ResolvedReference } from './resolved-reference.ts';

type CallResolvedReference = ResolvedReference & {
    readonly node: CallExpression;
};

type CallExpressionDetails = { readonly node: CallExpression; readonly amountOfCallExpressions: number; };

function getCallDetails(initialCall: Readonly<CallExpression>): Readonly<CallExpressionDetails> {
    let node = initialCall;
    let count = 0;

    while (node.parent.type === 'CallExpression' && node.parent.callee === node) {
        node = node.parent;
        count += 1;
    }

    return { node, amountOfCallExpressions: count };
}

function collectNamedCallReferences(references: readonly ResolvedReference[]): readonly CallResolvedReference[] {
    const calls: CallResolvedReference[] = [];
    references.forEach(function (reference) {
        if (!isCallExpression(reference.node) || !isConstantPath(reference.path)) {
            return;
        }
        const { node, amountOfCallExpressions } = getCallDetails(reference.node);
        calls.push({
            ...reference,
            node,
            resolvedPath: reformatLastPathSegmentWithCallExpressions(
                reference.resolvedPath,
                amountOfCallExpressions
            )
        });
    });

    return calls;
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

export function recognizeMochaCalls(
    resolvedReferences: readonly ResolvedReference[],
    names: readonly NameDetails[]
): readonly ResolvedReferenceWithNameDetails[] {
    const calls = collectNamedCallReferences(resolvedReferences);

    return flatMapWithArgs(calls, findRecognizedCalls, names);
}
