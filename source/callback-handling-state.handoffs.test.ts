import assert from 'node:assert';
import type { Rule, SourceCode } from 'eslint';
import { suite, test } from 'mocha';
import {
    type CallbackHandlingOperation,
    type CallbackPathState,
    getCodeAfterCallbackHandlingNode,
    updatePathState
} from './callback-handling-state.ts';

const sourceCode = {} as unknown as SourceCode;
const handoffTypes = [ 'callbackHandoff', 'valueHandoff' ] as const;

function createHandoff(type: typeof handoffTypes[number]): CallbackHandlingOperation {
    return { node: { name: 'callbackArgument', type: 'Identifier' } as unknown as Rule.Node, type };
}

function createPathState(callbackHandled: boolean): CallbackPathState {
    const callbackReferences = { aliasBindings: new Set([ 'done' ]), containerPropertiesByBinding: new Map() };
    const noReferences = { aliasBindings: new Set<string>(), containerPropertiesByBinding: new Map() };

    return {
        callbackHandled,
        handledReferences: callbackHandled ? callbackReferences : noReferences,
        unhandledReferences: callbackReferences,
        sharedHandledReferences: callbackHandled ? callbackReferences : noReferences,
        sharedReferences: callbackReferences
    };
}

suite('callback handling state handoffs', function () {
    for (const type of handoffTypes) {
        test(`updatePathState() treats a ${type} as callback handling`, function () {
            const nextState = updatePathState(sourceCode, createPathState(false), createHandoff(type));

            assert.deepStrictEqual(nextState, createPathState(true));
        });

        test(`getCodeAfterCallbackHandlingNode() ignores a ${type}`, function () {
            const node = getCodeAfterCallbackHandlingNode(sourceCode, createPathState(true), createHandoff(type));

            assert.strictEqual(node, undefined);
        });
    }
});
