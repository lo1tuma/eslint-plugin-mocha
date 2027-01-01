import assert from 'node:assert';
import type { Rule } from 'eslint';
import { suite, test } from 'mocha';
import { collectCallbackHandlingNodes } from './callback-handling-node-collector.ts';
import type {
    CallbackHandlingContext,
    CallbackHandlingOperation,
    CallbackPathState
} from './callback-handling-state.ts';

type MutableSegment = {
    readonly id: string;
    readonly nextSegments: readonly MutableSegment[];
    readonly prevSegments: readonly MutableSegment[];
};
type SegmentEdge = readonly [string, string];
type IdentifierNode = Readonly<Parameters<Exclude<Rule.RuleListener['Identifier'], undefined>>[0]>;

function identifier(name: string): IdentifierNode {
    return { id: name, name, type: 'Identifier' } as unknown as IdentifierNode;
}

function readSegment(segments: ReadonlyMap<string, MutableSegment>, id: string): MutableSegment {
    const segment = segments.get(id);

    if (segment === undefined) {
        throw new Error(`Expected segment "${id}".`);
    }

    return segment;
}

function createSegmentGraph(
    segmentIds: readonly string[],
    edges: readonly SegmentEdge[]
): ReadonlyMap<string, MutableSegment> {
    const segments = new Map<string, MutableSegment>();

    for (const id of segmentIds) {
        segments.set(id, {
            id,
            get nextSegments() {
                return edges
                    .filter(function ([ previousId ]) {
                        return previousId === id;
                    })
                    .map(function ([ , nextId ]) {
                        return readSegment(segments, nextId);
                    });
            },
            get prevSegments() {
                return edges
                    .filter(function ([ , nextId ]) {
                        return nextId === id;
                    })
                    .map(function ([ previousId ]) {
                        return readSegment(segments, previousId);
                    });
            }
        });
    }

    return segments;
}

function createSelfReferentialSegment(id: string): MutableSegment {
    const segment = {
        id,
        get nextSegments() {
            return [ segment ];
        },
        get prevSegments() {
            return [ segment ];
        }
    };

    return segment;
}

function asCodePathSegment(segment: MutableSegment): Rule.CodePathSegment {
    return segment as unknown as Rule.CodePathSegment;
}

function createCodePath(initialSegment: MutableSegment): Rule.CodePath {
    return {
        initialSegment: asCodePathSegment(initialSegment)
    } as unknown as Rule.CodePath;
}

function createSourceCode(): Rule.RuleContext['sourceCode'] {
    return Object.create(null) as Rule.RuleContext['sourceCode'];
}

function createSourceCodeWithEmptyScope(): Rule.RuleContext['sourceCode'] {
    return {
        getScope() {
            return { set: new Map(), upper: null };
        }
    } as unknown as Rule.RuleContext['sourceCode'];
}

function bindingAssignment(node: Readonly<Rule.Node>, target: string): CallbackHandlingOperation {
    return {
        node,
        source: null,
        target,
        type: 'bindingAssignment'
    };
}

function keepStates(states: readonly CallbackPathState[]): readonly CallbackPathState[] {
    return states;
}

function markStatesHandled(states: readonly CallbackPathState[]): readonly CallbackPathState[] {
    return states.map(function (state) {
        return { ...state, callbackHandled: true };
    });
}

function reportUnhandledState(
    _context: Readonly<CallbackHandlingContext>,
    state: Readonly<CallbackPathState>,
    operation: Readonly<CallbackHandlingOperation>
): Rule.Node | undefined {
    return state.callbackHandled ? undefined : operation.node;
}

const assignedNode = identifier('assigned');
const lastNode = identifier('last');

function createContextWithConditionalAliases(aliasCount: number): CallbackHandlingContext {
    const indexes = Array.from({ length: aliasCount }, function (_value, index) {
        return index;
    });
    const edges = indexes.flatMap(function (index): readonly SegmentEdge[] {
        return [
            [ `condition${index}`, `assignment${index}` ],
            [ `condition${index}`, `condition${index + 1}` ],
            [ `assignment${index}`, `condition${index + 1}` ]
        ];
    });
    const last = `condition${aliasCount}`;
    const segmentIds = new Set([ ...edges.flat(), 'last' ]);
    const segments = createSegmentGraph(Array.from(segmentIds), [ ...edges, [ last, 'last' ] ]);
    const assignments = indexes.map(function (index) {
        const assignment: CallbackHandlingOperation = {
            node: assignedNode,
            source: identifier('done'),
            target: `alias${index}`,
            type: 'bindingAssignment'
        };
        return [ `assignment${index}`, [ assignment ] ] as const;
    });
    const resets = indexes.map(function (index) {
        return bindingAssignment(lastNode, `alias${index}`);
    });
    return {
        callbackBinding: 'done',
        codePath: createCodePath(readSegment(segments, 'condition0')),
        operationsBySegmentId: new Map<string, readonly CallbackHandlingOperation[]>([ ...assignments, [
            'last',
            resets
        ] ]),
        sourceCode: createSourceCodeWithEmptyScope()
    };
}

suite('collectCallbackHandlingNodes()', function () {
    test('stops revisiting unchanged self-referential segments without reports', function () {
        const loop = createSelfReferentialSegment('loop');

        const result = collectCallbackHandlingNodes(
            {
                callbackBinding: 'done',
                codePath: createCodePath(loop),
                operationsBySegmentId: new Map(),
                sourceCode: createSourceCode()
            },
            function () {
                return undefined;
            },
            keepStates
        );

        assert.deepStrictEqual(result, []);
    });

    test('continues into following segments after reports with unchanged path state', function () {
        const segments = createSegmentGraph([ 'start', 'end' ], [ [ 'start', 'end' ] ]);
        const start = readSegment(segments, 'start');
        const firstNode = identifier('first');
        const secondNode = identifier('second');

        const result = collectCallbackHandlingNodes(
            {
                callbackBinding: 'done',
                codePath: createCodePath(start),
                operationsBySegmentId: new Map([
                    [ 'start', [ bindingAssignment(firstNode, 'first') ] ],
                    [ 'end', [ bindingAssignment(secondNode, 'second') ] ]
                ]),
                sourceCode: createSourceCode()
            },
            function (_context, _pathState, operation) {
                return operation.node;
            },
            keepStates
        );

        assert.deepStrictEqual(result, [ firstNode, secondNode ]);
    });

    test('reports each node of a loop once when all its segments report', function () {
        const segments = createSegmentGraph(
            [ 'condition', 'body' ],
            [
                [ 'condition', 'body' ],
                [ 'body', 'condition' ]
            ]
        );
        const conditionNode = identifier('condition');
        const bodyNode = identifier('body');

        const result = collectCallbackHandlingNodes(
            {
                callbackBinding: 'done',
                codePath: createCodePath(readSegment(segments, 'condition')),
                operationsBySegmentId: new Map([
                    [ 'condition', [ bindingAssignment(conditionNode, 'condition') ] ],
                    [ 'body', [ bindingAssignment(bodyNode, 'body') ] ]
                ]),
                sourceCode: createSourceCode()
            },
            function (_context, _pathState, operation) {
                return operation.node;
            },
            keepStates
        );

        assert.deepStrictEqual(result, [ conditionNode, bodyNode ]);
    });

    test('does not enqueue an already pending segment through another path', function () {
        const segments = createSegmentGraph(
            [ 'start', 'left', 'right' ],
            [
                [ 'start', 'left' ],
                [ 'start', 'right' ],
                [ 'left', 'right' ]
            ]
        );
        const start = readSegment(segments, 'start');
        const rightNode = identifier('right');
        let rightVisits = 0;

        const operationsBySegmentId: ReadonlyMap<string, CallbackHandlingOperation[]> = new Map([
            [ 'start', [ bindingAssignment(identifier('start'), 'start') ] ],
            [ 'left', [ bindingAssignment(identifier('left'), 'left') ] ],
            [ 'right', [ bindingAssignment(rightNode, 'right') ] ]
        ]);

        collectCallbackHandlingNodes(
            {
                callbackBinding: 'done',
                codePath: createCodePath(start),
                operationsBySegmentId,
                sourceCode: createSourceCode()
            },
            function (_context, _pathState, operation) {
                if (operation.node === rightNode) {
                    rightVisits += 1;
                }

                return undefined;
            },
            keepStates
        );

        assert.strictEqual(rightVisits, 1);
    });

    test('keeps up to 16 states without reducing them', function () {
        const result = collectCallbackHandlingNodes(
            createContextWithConditionalAliases(4),
            reportUnhandledState,
            markStatesHandled
        );

        assert.deepStrictEqual(result, [ assignedNode, lastNode ]);
    });

    test('reduces the states of every segment when a segment has more than 16', function () {
        const result = collectCallbackHandlingNodes(
            createContextWithConditionalAliases(5),
            reportUnhandledState,
            markStatesHandled
        );

        assert.deepStrictEqual(result, []);
    });
});
