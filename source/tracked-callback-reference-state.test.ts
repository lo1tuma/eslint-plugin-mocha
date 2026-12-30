import assert from 'node:assert';
import type { Rule, Scope, SourceCode } from 'eslint';
import { suite, test } from 'mocha';
import {
    applyBindingSourceValue,
    applyContainerPropertyAssignment,
    getTrackedContainerPropertiesFromExpression,
    haveSamePendingPathStates,
    haveSameTrackedBindings,
    haveSameTrackedContainerProperties,
    mergeIncomingPendingPathStates,
    type PendingPathState,
    type TrackedBinding
} from './tracked-callback-reference-state.ts';

type IdentifierNode = Readonly<Parameters<Exclude<Rule.RuleListener['Identifier'], undefined>>[0]>;
type PropertyNode = Readonly<Parameters<Exclude<Rule.RuleListener['Property'], undefined>>[0]>;
type ObjectExpressionNode = Readonly<Parameters<Exclude<Rule.RuleListener['ObjectExpression'], undefined>>[0]>;
type SpreadElementNode = Extract<
    Readonly<ObjectExpressionNode['properties'][number]>,
    { readonly type: 'SpreadElement'; }
>;

function asSourceCode(sourceCode: Readonly<Record<string, unknown>>): SourceCode {
    return sourceCode as unknown as SourceCode;
}

function createSourceCode(): SourceCode {
    const scope = {
        childScopes: [],
        set: new Map(),
        upper: null
    } as unknown as Scope.Scope;

    return asSourceCode({
        getScope() {
            return scope;
        }
    });
}

function identifier(name: string): IdentifierNode {
    return { type: 'Identifier', name } as unknown as IdentifierNode;
}

function property(
    key: Readonly<Rule.Node>,
    value: Readonly<Rule.Node>,
    kind: 'get' | 'init' = 'init'
): PropertyNode {
    return {
        computed: false,
        key,
        kind,
        type: 'Property',
        value
    } as unknown as PropertyNode;
}

function objectExpression(
    properties: readonly Readonly<PropertyNode | SpreadElementNode>[]
): ObjectExpressionNode {
    return { properties, type: 'ObjectExpression' } as unknown as ObjectExpressionNode;
}

function pendingPathState(
    hasUnhandledPath: boolean,
    aliasBindings: readonly TrackedBinding[] = [],
    containerPropertiesByBinding: readonly (readonly [TrackedBinding, readonly string[]])[] = []
): PendingPathState {
    return {
        aliasBindings: new Set(aliasBindings),
        containerPropertiesByBinding: new Map(
            containerPropertiesByBinding.map(function ([ binding, properties ]) {
                return [ binding, new Set(properties) ] as const;
            })
        ),
        hasUnhandledPath
    };
}

suite('tracked callback reference state', function () {
    test('haveSamePendingPathStates() distinguishes handled and unhandled states with the same references', function () {
        assert.strictEqual(
            haveSamePendingPathStates(
                pendingPathState(true, [ 'done' ]),
                pendingPathState(false, [ 'done' ])
            ),
            false
        );
    });

    test('mergeIncomingPendingPathStates() drops bindings without shared properties', function () {
        const nextState = mergeIncomingPendingPathStates([
            pendingPathState(true, [], [ [ 'callbacks', [ 'done' ] ] ]),
            pendingPathState(true, [], [ [ 'callbacks', [] ] ])
        ]);

        assert.deepStrictEqual(nextState.containerPropertiesByBinding, new Map());
    });

    suite('callback containers', function () {
        test('getTrackedContainerPropertiesFromExpression() returns undefined for an array without callbacks', function () {
            const array = { elements: [ identifier('noop') ], type: 'ArrayExpression' } as unknown as Rule.Node;

            assert.strictEqual(
                getTrackedContainerPropertiesFromExpression(
                    createSourceCode(),
                    array,
                    pendingPathState(true, [ 'done' ])
                ),
                undefined
            );
        });

        test('getTrackedContainerPropertiesFromExpression() returns undefined for untracked identifiers', function () {
            assert.strictEqual(
                getTrackedContainerPropertiesFromExpression(
                    createSourceCode(),
                    identifier('callbacks'),
                    pendingPathState(true)
                ),
                undefined
            );
        });

        test('getTrackedContainerPropertiesFromExpression() returns undefined for callback containers without tracked properties', function () {
            const callbackContainer = objectExpression([ property(identifier('done'), identifier('done'), 'get') ]);
            assert.strictEqual(
                getTrackedContainerPropertiesFromExpression(
                    createSourceCode(),
                    callbackContainer,
                    pendingPathState(true, [ 'done' ])
                ),
                undefined
            );
        });
    });

    test('applyBindingSourceValue() ignores identifier sources without tracked container properties', function () {
        const nextState = applyBindingSourceValue(
            createSourceCode(),
            pendingPathState(true),
            identifier('callbacks'),
            'forwarded'
        );

        assert.deepStrictEqual(nextState.containerPropertiesByBinding, new Map());
    });

    test('getTrackedContainerPropertiesFromExpression() ignores spread entries even when they look initialized', function () {
        const trackedProperties = getTrackedContainerPropertiesFromExpression(
            createSourceCode(),
            objectExpression([ {
                argument: identifier('rest'),
                kind: 'init',
                type: 'SpreadElement'
            } as unknown as SpreadElementNode ]),
            pendingPathState(true, [ 'done' ])
        );

        assert.strictEqual(trackedProperties, undefined);
    });

    suite('container property assignments', function () {
        test('applyContainerPropertyAssignment() removes bindings whose tracked properties become empty', function () {
            const nextState = applyContainerPropertyAssignment(
                createSourceCode(),
                pendingPathState(true, [], [ [ 'callbacks', [ 'done' ] ] ]),
                {
                    propertyName: 'done',
                    source: null,
                    target: 'callbacks'
                }
            );

            assert.deepStrictEqual(nextState.containerPropertiesByBinding, new Map());
        });

        test('applyContainerPropertyAssignment() preserves unrelated tracked containers', function () {
            const nextState = applyContainerPropertyAssignment(
                createSourceCode(),
                pendingPathState(true, [], [ [ 'callbacks', [ 'done' ] ], [ 'otherCallbacks', [ 'finish' ] ] ]),
                {
                    propertyName: 'done',
                    source: null,
                    target: 'callbacks'
                }
            );

            assert.deepStrictEqual(
                nextState.containerPropertiesByBinding,
                new Map([ [ 'otherCallbacks', new Set([ 'finish' ]) ] ])
            );
        });

        test('applyContainerPropertyAssignment() removes only the assigned tracked property', function () {
            const nextState = applyContainerPropertyAssignment(
                createSourceCode(),
                pendingPathState(true, [], [ [ 'callbacks', [ 'done', 'finish' ] ] ]),
                {
                    propertyName: 'done',
                    source: null,
                    target: 'callbacks'
                }
            );

            assert.deepStrictEqual(
                nextState.containerPropertiesByBinding,
                new Map([ [ 'callbacks', new Set([ 'finish' ]) ] ])
            );
        });
    });

    test('getTrackedContainerPropertiesFromExpression() ignores non-property entries even when they look initialized', function () {
        const trackedProperties = getTrackedContainerPropertiesFromExpression(
            createSourceCode(),
            objectExpression([ {
                argument: identifier('rest'),
                kind: 'init',
                type: 'SpreadElement'
            } as unknown as SpreadElementNode ]),
            pendingPathState(true, [ 'done' ])
        );

        assert.strictEqual(trackedProperties, undefined);
    });

    test('haveSameTrackedBindings() detects different binding counts', function () {
        assert.strictEqual(haveSameTrackedBindings(new Set([ 'done' ]), new Set()), false);
        assert.strictEqual(haveSameTrackedBindings(new Set([ 'done' ]), new Set([ 'done', 'finish' ])), false);
        assert.strictEqual(haveSameTrackedBindings(new Set([ 'done', 'finish' ]), new Set([ 'done', 'other' ])), false);
    });

    test('haveSameTrackedContainerProperties() detects different tracked properties', function () {
        const matchesEmptyContainer = haveSameTrackedContainerProperties(
            new Map([
                [ 'obj', new Set([ 'someFunc' ]) ]
            ]),
            new Map()
        );
        assert.strictEqual(matchesEmptyContainer, false);

        const matchesExtraBinding = haveSameTrackedContainerProperties(
            new Map([
                [ 'obj', new Set([ 'someFunc' ]) ]
            ]),
            new Map([
                [ 'other', new Set([ 'someFunc' ]) ],
                [ 'obj', new Set([ 'someFunc' ]) ]
            ])
        );
        assert.strictEqual(matchesExtraBinding, false);

        const matchesDifferentBinding = haveSameTrackedContainerProperties(
            new Map([
                [ 'obj', new Set([ 'someFunc' ]) ]
            ]),
            new Map([
                [ 'other', new Set([ 'someFunc' ]) ]
            ])
        );
        assert.strictEqual(matchesDifferentBinding, false);

        const matchesExtraProperty = haveSameTrackedContainerProperties(
            new Map([
                [ 'obj', new Set([ 'someFunc' ]) ]
            ]),
            new Map([
                [ 'obj', new Set([ 'someFunc', 'otherFunc' ]) ]
            ])
        );
        assert.strictEqual(matchesExtraProperty, false);

        const matchesDifferentProperty = haveSameTrackedContainerProperties(
            new Map([
                [ 'obj', new Set([ 'someFunc', 'otherFunc' ]) ]
            ]),
            new Map([
                [ 'obj', new Set([ 'someFunc', 'thirdFunc' ]) ]
            ])
        );
        assert.strictEqual(matchesDifferentProperty, false);
    });
});
