import assert from 'node:assert';
import { suite, test } from 'mocha';
import type { CallbackPathState } from './callback-handling-state.ts';
import { separateReferencePairs } from './callback-reference-pairs.ts';
import type { TrackedReferenceState } from './tracked-callback-reference-state.ts';

function createReferences(
    aliases: readonly string[],
    properties: readonly (readonly [string, readonly string[]])[]
): TrackedReferenceState {
    return {
        aliasBindings: new Set(aliases),
        containerPropertiesByBinding: new Map(properties.map(function ([ binding, names ]) {
            return [ binding, new Set(names) ] as const;
        }))
    };
}

function createUnhandledState(references: TrackedReferenceState): CallbackPathState {
    return {
        callbackHandled: false,
        handledReferences: createReferences([], []),
        unhandledReferences: references,
        sharedHandledReferences: createReferences([], []),
        sharedReferences: references
    };
}

function createHandledState(references: TrackedReferenceState): CallbackPathState {
    return {
        callbackHandled: true,
        handledReferences: references,
        unhandledReferences: references,
        sharedHandledReferences: references,
        sharedReferences: references
    };
}

suite('separateReferencePairs()', function () {
    test('separates an unhandled state into one state for each pair of references', function () {
        const states = separateReferencePairs([
            createUnhandledState(createReferences([ 'done', 'finish' ], [ [ 'hooks', [ 'end' ] ] ]))
        ]);

        assert.deepStrictEqual(states, [
            createUnhandledState(createReferences([ 'done', 'finish' ], [])),
            createUnhandledState(createReferences([ 'done' ], [ [ 'hooks', [ 'end' ] ] ])),
            createUnhandledState(createReferences([ 'finish' ], [ [ 'hooks', [ 'end' ] ] ]))
        ]);
    });

    test('pairs the properties of one object', function () {
        const states = separateReferencePairs([
            createUnhandledState(createReferences([], [ [ 'hooks', [ 'end', 'error', 'close' ] ] ]))
        ]);

        assert.deepStrictEqual(states, [
            createUnhandledState(createReferences([], [ [ 'hooks', [ 'end', 'error' ] ] ])),
            createUnhandledState(createReferences([], [ [ 'hooks', [ 'end', 'close' ] ] ])),
            createUnhandledState(createReferences([], [ [ 'hooks', [ 'error', 'close' ] ] ]))
        ]);
    });

    test('separates a handled state into one state for each reference', function () {
        const states = separateReferencePairs([ createHandledState(createReferences([ 'done', 'finish' ], [])) ]);

        assert.deepStrictEqual(states, [
            createHandledState(createReferences([ 'done' ], [])),
            createHandledState(createReferences([ 'finish' ], []))
        ]);
    });

    test('keeps a state without references', function () {
        const state = createUnhandledState(createReferences([], []));

        assert.deepStrictEqual(separateReferencePairs([ state ]), [ state ]);
    });

    test('keeps an unhandled state with a single reference', function () {
        const state = createUnhandledState(createReferences([ 'done' ], []));

        assert.deepStrictEqual(separateReferencePairs([ state ]), [ state ]);
    });
});
