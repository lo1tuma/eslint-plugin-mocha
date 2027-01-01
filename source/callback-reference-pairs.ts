import { type CallbackPathState, mergeReferenceStates } from './callback-handling-state.ts';
import { intersectReferenceStates, type TrackedReferenceState } from './tracked-callback-reference-state.ts';

const noReference: TrackedReferenceState = { aliasBindings: new Set(), containerPropertiesByBinding: new Map() };

function listReferences(state: Readonly<TrackedReferenceState>): readonly TrackedReferenceState[] {
    const aliases = Array.from(state.aliasBindings, function (binding) {
        return { ...noReference, aliasBindings: new Set([ binding ]) };
    });
    const properties = Array.from(state.containerPropertiesByBinding).flatMap(function ([ binding, names ]) {
        return Array.from(names, function (name) {
            return { ...noReference, containerPropertiesByBinding: new Map([ [ binding, new Set([ name ]) ] ]) };
        });
    });
    return [ ...aliases, ...properties ];
}

function pairReferences(references: readonly TrackedReferenceState[]): readonly TrackedReferenceState[] {
    return references.flatMap(function (reference, index) {
        return references.slice(index + 1).map(function (laterReference) {
            return mergeReferenceStates([ reference, laterReference ]);
        });
    });
}

function keepReferences(
    state: Readonly<CallbackPathState>,
    references: Readonly<TrackedReferenceState>
): CallbackPathState {
    return {
        callbackHandled: state.callbackHandled,
        handledReferences: intersectReferenceStates([ state.handledReferences, references ]),
        unhandledReferences: intersectReferenceStates([ state.unhandledReferences, references ]),
        sharedHandledReferences: intersectReferenceStates([ state.sharedHandledReferences, references ]),
        sharedReferences: intersectReferenceStates([ state.sharedReferences, references ])
    };
}

function separateState(state: Readonly<CallbackPathState>): readonly CallbackPathState[] {
    const references = listReferences(state.unhandledReferences);
    const parts = state.callbackHandled ? references : pairReferences(references);
    return parts.length === 0 ? [ state ] : parts.map(function (part) {
        return keepReferences(state, part);
    });
}

export function separateReferencePairs(
    states: readonly Readonly<CallbackPathState>[]
): readonly CallbackPathState[] {
    return states.flatMap(separateState);
}
