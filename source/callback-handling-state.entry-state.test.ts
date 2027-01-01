import assert from 'node:assert';
import type { Rule } from 'eslint';
import { suite, test } from 'mocha';
import {
    type CallbackHandlingContext,
    type CallbackHandlingOperation,
    type CallbackPathState,
    collectEntryStates,
    mergePathStates,
    updatePathState
} from './callback-handling-state.ts';

type MutableSegment = {
    readonly id: string;
    readonly nextSegments: readonly MutableSegment[];
    readonly prevSegments: readonly MutableSegment[];
};

type CallExpressionNode = Readonly<Extract<CallbackHandlingOperation, { readonly type: 'call'; }>['node']>;
type IdentifierNode = Readonly<Parameters<Exclude<Rule.RuleListener['Identifier'], undefined>>[0]>;
type PathStateOptions = {
    readonly callbackHandled: boolean;
    readonly handledAliases: readonly string[];
    readonly handledContainerProperties: readonly (readonly [string, readonly string[]])[];
    readonly unhandledAliases: readonly string[];
};

function asCodePathSegment(segment: MutableSegment): Rule.CodePathSegment {
    return segment as unknown as Rule.CodePathSegment;
}

function createSegment(id: string): MutableSegment {
    return { id, nextSegments: [], prevSegments: [] };
}

function createSegmentWithPredecessors(id: string, prevSegments: readonly MutableSegment[]): MutableSegment {
    return {
        id,
        nextSegments: [],
        get prevSegments() {
            return Array.from(prevSegments);
        }
    };
}

function createCodePath(initialSegment: MutableSegment, returnedSegments: readonly MutableSegment[]): Rule.CodePath {
    return {
        initialSegment: asCodePathSegment(initialSegment),
        returnedSegments: returnedSegments.map(asCodePathSegment)
    } as unknown as Rule.CodePath;
}

function createSourceCode(): CallbackHandlingContext['sourceCode'] {
    const scope = {
        childScopes: [],
        set: new Map(),
        upper: null
    } as unknown as Rule.RuleContext['sourceCode']['scopeManager']['globalScope'];

    return {
        getScope() {
            return scope as unknown as ReturnType<Rule.RuleContext['sourceCode']['getScope']>;
        }
    } as unknown as CallbackHandlingContext['sourceCode'];
}

function createContext(codePath: Readonly<Rule.CodePath>): CallbackHandlingContext {
    return {
        callbackBinding: 'done',
        codePath,
        operationsBySegmentId: new Map(),
        sourceCode: createSourceCode()
    };
}

function identifier(name: string): IdentifierNode {
    return { name, type: 'Identifier' } as unknown as IdentifierNode;
}

function setParent(node: Readonly<Rule.Node> | null | undefined, parent: Readonly<Rule.Node>): void {
    if (node !== null && node !== undefined) {
        const nodeWithParent = node as Rule.Node & { readonly parent: Rule.Node; };
        nodeWithParent.parent = parent;
    }
}

function callOperation(
    callee: Readonly<Rule.Node>,
    args: readonly Readonly<CallExpressionNode['arguments'][number]>[]
): Parameters<typeof updatePathState>[2] {
    const node = {
        arguments: args,
        callee,
        type: 'CallExpression'
    } as unknown as CallExpressionNode;

    setParent(callee, node);

    for (const argument of args) {
        setParent(argument as unknown as Rule.Node, node);
    }

    return {
        node,
        type: 'call'
    };
}

function createPathState(overrides: PathStateOptions): CallbackPathState {
    return {
        callbackHandled: overrides.callbackHandled,
        handledReferences: {
            aliasBindings: new Set(overrides.handledAliases),
            containerPropertiesByBinding: new Map(
                overrides.handledContainerProperties.map(function ([ binding, properties ]) {
                    return [ binding, new Set(properties) ] as const;
                })
            )
        },
        unhandledReferences: {
            aliasBindings: new Set(overrides.unhandledAliases),
            containerPropertiesByBinding: new Map()
        },
        sharedHandledReferences: {
            aliasBindings: new Set(overrides.handledAliases),
            containerPropertiesByBinding: new Map()
        },
        sharedReferences: {
            aliasBindings: new Set(overrides.unhandledAliases),
            containerPropertiesByBinding: new Map()
        }
    };
}

const initialState = createPathState({
    callbackHandled: false,
    handledAliases: [],
    handledContainerProperties: [],
    unhandledAliases: [ 'done' ]
});

function createVisitedState(unhandledAliases: readonly string[]): CallbackPathState {
    return createPathState({
        callbackHandled: true,
        handledAliases: [ 'done' ],
        handledContainerProperties: [],
        unhandledAliases
    });
}

function createStateWithAliasOnSomePaths(): CallbackPathState {
    const [ mergedState ] = mergePathStates([
        createPathState({
            callbackHandled: false,
            handledAliases: [],
            handledContainerProperties: [],
            unhandledAliases: [ 'done', 'finish' ]
        }),
        initialState
    ]);

    return mergedState;
}

suite('callback handling entry state helpers', function () {
    test('updatePathState() ignores unknown delegate calls', function () {
        const nextState = updatePathState(
            createSourceCode(),
            createPathState({
                callbackHandled: false,
                handledAliases: [],
                handledContainerProperties: [],
                unhandledAliases: [ 'done' ]
            }),
            callOperation(identifier('scheduleLater'), [ identifier('done') ])
        );

        assert.strictEqual(nextState.callbackHandled, false);
        assert.deepStrictEqual(Array.from(nextState.handledReferences.aliasBindings, String), []);
    });

    suite('mergePathStates()', function () {
        test('merges tracked container properties', function () {
            const [ state ] = mergePathStates([ 'complete', 'finish' ].map(function (propertyName) {
                return createPathState({
                    callbackHandled: false,
                    handledAliases: [],
                    handledContainerProperties: [ [ 'callbacks', [ propertyName ] ] ],
                    unhandledAliases: [ 'done' ]
                });
            }));

            assert.deepStrictEqual(
                state.handledReferences.containerPropertiesByBinding.get('callbacks'),
                new Set([ 'complete', 'finish' ])
            );
        });

        test('marks the callback as handled when one state handled it', function () {
            const [ state ] = mergePathStates([ createVisitedState([ 'done' ]), initialState ]);

            assert.strictEqual(state.callbackHandled, true);
        });

        test('keeps the callback unhandled when no state handled it', function () {
            const [ state ] = mergePathStates([ initialState, initialState ]);

            assert.strictEqual(state.callbackHandled, false);
        });

        test('ignores states without a handled callback for the shared handled references', function () {
            const [ state ] = mergePathStates([ createVisitedState([ 'finish' ]), initialState ]);

            assert.deepStrictEqual(state.sharedHandledReferences.aliasBindings, new Set([ 'done' ]));
        });

        test('shares only the references that every state has', function () {
            const [ state ] = mergePathStates([ createVisitedState([ 'done', 'finish' ]), initialState ]);

            assert.deepStrictEqual(state.sharedReferences.aliasBindings, new Set([ 'done' ]));
        });
    });

    test('updatePathState() handles only the shared references when a shared reference is called', function () {
        const nextState = updatePathState(
            createSourceCode(),
            createStateWithAliasOnSomePaths(),
            callOperation(identifier('done'), [])
        );

        assert.deepStrictEqual(nextState.sharedHandledReferences.aliasBindings, new Set([ 'done' ]));
    });

    test('updatePathState() handles all references when a reference of some paths is called', function () {
        const nextState = updatePathState(
            createSourceCode(),
            createStateWithAliasOnSomePaths(),
            callOperation(identifier('finish'), [])
        );

        assert.deepStrictEqual(nextState.sharedHandledReferences.aliasBindings, new Set([ 'done', 'finish' ]));
    });

    test('collectEntryStates() keeps the states of all predecessors separate', function () {
        const start = createSegment('start');
        const end = createSegmentWithPredecessors('end', [ createSegment('left'), createSegment('right') ]);
        const leftState = createVisitedState([ 'left' ]);
        const rightState = createVisitedState([ 'right' ]);

        const entryStates = collectEntryStates(
            createContext(createCodePath(start, [ end ])),
            asCodePathSegment(end),
            new Map([ [ 'left', [ leftState ] ], [ 'right', [ rightState ] ] ])
        );

        assert.deepStrictEqual(entryStates, [ leftState, rightState ]);
    });

    test('collectEntryStates() returns the initial state for a segment without predecessors', function () {
        const start = createSegment('start');
        const orphan = createSegment('orphan');

        const entryStates = collectEntryStates(
            createContext(createCodePath(start, [ orphan ])),
            asCodePathSegment(orphan),
            new Map()
        );

        assert.deepStrictEqual(entryStates, [ initialState ]);
    });

    test('collectEntryStates() ignores predecessor states for the initial segment', function () {
        const start = createSegmentWithPredecessors('start', [ createSegment('previous') ]);

        const entryStates = collectEntryStates(
            createContext(createCodePath(start, [ start ])),
            asCodePathSegment(start),
            new Map([ [ 'previous', [ createVisitedState([ 'finish' ]) ] ] ])
        );

        assert.deepStrictEqual(entryStates, [ initialState ]);
    });

    test('collectEntryStates() ignores predecessors that were not visited yet', function () {
        const start = createSegment('start');
        const end = createSegmentWithPredecessors('end', [ createSegment('left'), createSegment('missing') ]);
        const leftState = createVisitedState([ 'finish' ]);

        const entryStates = collectEntryStates(
            createContext(createCodePath(start, [ end ])),
            asCodePathSegment(end),
            new Map([ [ 'left', [ leftState ] ] ])
        );

        assert.deepStrictEqual(entryStates, [ leftState ]);
    });
});
