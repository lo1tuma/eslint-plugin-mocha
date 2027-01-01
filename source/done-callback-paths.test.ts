import assert from 'node:assert';
import type { Rule } from 'eslint';
import { suite, test } from 'mocha';
import {
    analyzeOperations,
    bindingAssignment,
    callbackHandoff,
    callExpression,
    callOperation,
    containerPropertyAssignment,
    createCodePath,
    createSegment,
    createSegmentGraph,
    createSourceCode,
    createThreeBranchCodePath,
    identifier,
    literal,
    memberExpression,
    objectExpression,
    privateIdentifier,
    property,
    readSegment,
    spreadElement,
    type OperationsBySegmentId
} from './done-callback-paths.test-support.ts';
import {
    getMemberExpressionBindingAndProperty
} from './tracked-callback-reference-state.ts';

function createTwoBranchCodePath(): Rule.CodePath {
    const segments = createSegmentGraph(
        [ 'start', 'left', 'right', 'end' ],
        [
            [ 'start', 'left' ],
            [ 'start', 'right' ],
            [ 'left', 'end' ],
            [ 'right', 'end' ]
        ]
    );

    return createCodePath(readSegment(segments, 'start'), [ readSegment(segments, 'end') ]);
}

function createLinearCodePath(): Rule.CodePath {
    const segments = createSegmentGraph(
        [ 'start', 'end' ],
        [ [ 'start', 'end' ] ]
    );

    return createCodePath(readSegment(segments, 'start'), [ readSegment(segments, 'end') ]);
}

function failUnexpectedTraversal(): void {
    throw new Error('Unexpected traversal.');
}

suite('done callback path helpers', function () {
    suite('fixtures', function () {
        test('readSegment() throws for unknown segment ids', function () {
            assert.throws(
                function readMissingSegment() {
                    readSegment(createSegmentGraph([ 'start' ], []), 'missing');
                },
                {
                    message: 'Expected segment "missing".'
                }
            );
        });

        test('createCodePath() does not support segment traversal', function () {
            const segment = createSegment('start');
            const codePath = createCodePath(segment, [ segment ]);

            assert.throws(
                function traverseCodePath() {
                    codePath.traverseSegments(failUnexpectedTraversal);
                },
                {
                    message: 'Code path traversal is not supported by this fixture.'
                }
            );
        });
    });

    suite('member expressions', function () {
        test('getMemberExpressionBindingAndProperty() resolves direct and literal properties', function () {
            const sourceCode = createSourceCode();

            const directMember = memberExpression(identifier('obj'), identifier('done'));
            assert.deepStrictEqual(
                getMemberExpressionBindingAndProperty(sourceCode, directMember),
                { binding: 'obj', propertyName: 'done' }
            );
            const literalMember = memberExpression(identifier('obj'), literal('done'), true);
            assert.deepStrictEqual(
                getMemberExpressionBindingAndProperty(sourceCode, literalMember),
                { binding: 'obj', propertyName: 'done' }
            );
        });

        test('getMemberExpressionBindingAndProperty() separates private from public properties', function () {
            const privateMember = memberExpression(identifier('obj'), privateIdentifier('done'));

            assert.deepStrictEqual(
                getMemberExpressionBindingAndProperty(createSourceCode(), privateMember),
                { binding: 'obj', propertyName: '#done' }
            );
        });

        test('getMemberExpressionBindingAndProperty() ignores unresolved properties', function () {
            const sourceCode = createSourceCode();

            const computedMember = memberExpression(identifier('obj'), identifier('key'), true);
            assert.deepStrictEqual(
                getMemberExpressionBindingAndProperty(sourceCode, computedMember),
                { binding: 'obj', propertyName: undefined }
            );
            const unsupportedMember = memberExpression(identifier('obj'), callExpression(identifier('key'), []));
            assert.deepStrictEqual(
                getMemberExpressionBindingAndProperty(sourceCode, unsupportedMember),
                { binding: 'obj', propertyName: undefined }
            );
            const factoryMember = memberExpression(callExpression(identifier('factory'), []), identifier('done'));
            assert.strictEqual(getMemberExpressionBindingAndProperty(sourceCode, factoryMember), undefined);
        });
    });

    suite('branch state', function () {
        test('hasUnhandledReturnPath() keeps aliases shared by every branch', function () {
            const operationsBySegmentId: OperationsBySegmentId = new Map([
                [ 'left', [ bindingAssignment('next', identifier('done')) ] ],
                [ 'right', [ bindingAssignment('next', identifier('done')) ] ],
                [ 'end', [ callOperation(identifier('foo'), [ identifier('next') ]) ] ]
            ]);

            const result = analyzeOperations(operationsBySegmentId, createTwoBranchCodePath());

            assert.strictEqual(result, false);
        });

        test('hasUnhandledReturnPath() drops aliases missing from one branch', function () {
            const operationsBySegmentId: OperationsBySegmentId = new Map([
                [ 'left', [ bindingAssignment('next', identifier('done')) ] ],
                [ 'end', [ callOperation(identifier('foo'), [ identifier('next') ]) ] ]
            ]);

            const result = analyzeOperations(operationsBySegmentId, createTwoBranchCodePath());

            assert.strictEqual(result, true);
        });

        test('hasUnhandledReturnPath() stops processing later operations after a callback has been handled', function () {
            const operationsBySegmentId: OperationsBySegmentId = new Map([ [
                'end',
                [
                    callOperation(identifier('foo'), [ identifier('done') ]),
                    bindingAssignment('next', identifier('done'))
                ]
            ] ]);

            const result = analyzeOperations(operationsBySegmentId, createLinearCodePath());

            assert.strictEqual(result, false);
        });

        test('hasUnhandledReturnPath() keeps shared container properties across branches', function () {
            const operationsBySegmentId: OperationsBySegmentId = new Map([
                [ 'left', [ containerPropertyAssignment('obj', 'someFunc', identifier('done')) ] ],
                [ 'right', [ containerPropertyAssignment('obj', 'someFunc', identifier('done')) ] ],
                [ 'end', [ callOperation(identifier('foo'), [ identifier('obj') ]) ] ]
            ]);

            const result = analyzeOperations(operationsBySegmentId, createTwoBranchCodePath());

            assert.strictEqual(result, false);
        });

        test('hasUnhandledReturnPath() drops container properties when branches diverge', function () {
            const operationsBySegmentId: OperationsBySegmentId = new Map([
                [ 'left', [ containerPropertyAssignment('obj', 'someFunc', identifier('done')) ] ],
                [ 'right', [ containerPropertyAssignment('obj', 'otherFunc', identifier('done')) ] ],
                [ 'end', [ callOperation(identifier('foo'), [ identifier('obj') ]) ] ]
            ]);

            const result = analyzeOperations(operationsBySegmentId, createTwoBranchCodePath());

            assert.strictEqual(result, true);
        });

        test('hasUnhandledReturnPath() drops container properties missing from any branch', function () {
            const operationsBySegmentId: OperationsBySegmentId = new Map([
                [ 'left', [ containerPropertyAssignment('obj', 'someFunc', identifier('done')) ] ],
                [ 'middle', [ containerPropertyAssignment('obj', 'someFunc', identifier('done')) ] ],
                [ 'end', [ callOperation(identifier('foo'), [ identifier('obj') ]) ] ]
            ]);

            const result = analyzeOperations(operationsBySegmentId, createThreeBranchCodePath());

            assert.strictEqual(result, true);
        });
    });

    suite('callback containers', function () {
        test('hasUnhandledReturnPath() treats handled callback arguments as callback handoffs', function () {
            const start = createSegment('start');

            const operationsBySegmentId: OperationsBySegmentId = new Map([ [ 'start', [
                callbackHandoff(identifier('callbackArgument'))
            ] ] ]);

            const result = analyzeOperations(operationsBySegmentId, createCodePath(start, [ start ]));

            assert.strictEqual(result, false);
        });

        test('hasUnhandledReturnPath() handles inline callback containers with static keys', function () {
            const start = createSegment('start');

            const callbackContainer = objectExpression([ property(literal('someFunc'), identifier('done')) ]);
            const operationsBySegmentId: OperationsBySegmentId = new Map([
                [
                    'start',
                    [
                        callOperation(identifier('foo'), [
                            callbackContainer
                        ])
                    ]
                ]
            ]);

            const result = analyzeOperations(operationsBySegmentId, createCodePath(start, [ start ]));

            assert.strictEqual(result, false);
        });

        test('hasUnhandledReturnPath() ignores spread elements in callback containers', function () {
            const start = createSegment('start');

            const callbackContainer = objectExpression([
                property(literal('someFunc'), identifier('done')),
                spreadElement(identifier('rest'))
            ]);
            const operationsBySegmentId: OperationsBySegmentId = new Map([
                [
                    'start',
                    [
                        callOperation(identifier('foo'), [
                            callbackContainer
                        ])
                    ]
                ]
            ]);

            const result = analyzeOperations(operationsBySegmentId, createCodePath(start, [ start ]));

            assert.strictEqual(result, false);
        });

        test('hasUnhandledReturnPath() ignores inline callback containers with dynamic keys', function () {
            const start = createSegment('start');

            const callbackContainer = objectExpression([ property(identifier('someFunc'), identifier('done'), true) ]);
            const operationsBySegmentId: OperationsBySegmentId = new Map([
                [
                    'start',
                    [
                        callOperation(identifier('foo'), [
                            callbackContainer
                        ])
                    ]
                ]
            ]);

            const result = analyzeOperations(operationsBySegmentId, createCodePath(start, [ start ]));

            assert.strictEqual(result, true);
        });

        test('hasUnhandledReturnPath() tracks and clears dynamic container properties', function () {
            const start = createSegment('start');

            const trackedMember = memberExpression(identifier('obj'), identifier('key'), true);
            const trackedOperations: OperationsBySegmentId = new Map([
                [
                    'start',
                    [
                        containerPropertyAssignment('obj', undefined, identifier('done')),
                        callOperation(identifier('foo'), [
                            trackedMember
                        ])
                    ]
                ]
            ]);

            const trackedResult = analyzeOperations(trackedOperations, createCodePath(start, [ start ]));

            const clearedMember = memberExpression(identifier('obj'), identifier('key'), true);
            const clearedOperations: OperationsBySegmentId = new Map([
                [
                    'start',
                    [
                        containerPropertyAssignment('obj', undefined, identifier('done')),
                        containerPropertyAssignment('obj', undefined, null),
                        callOperation(identifier('foo'), [
                            clearedMember
                        ])
                    ]
                ]
            ]);

            const clearedResult = analyzeOperations(clearedOperations, createCodePath(start, [ start ]));

            assert.strictEqual(trackedResult, false);
            assert.strictEqual(clearedResult, true);
        });

        test('hasUnhandledReturnPath() preserves remaining container properties on targeted reassignment', function () {
            const start = createSegment('start');

            const operationsBySegmentId: OperationsBySegmentId = new Map([
                [
                    'start',
                    [
                        containerPropertyAssignment('obj', 'someFunc', identifier('done')),
                        containerPropertyAssignment('obj', 'otherFunc', identifier('done')),
                        containerPropertyAssignment('obj', 'someFunc', null),
                        callOperation(identifier('foo'), [ identifier('obj') ])
                    ]
                ]
            ]);

            const result = analyzeOperations(operationsBySegmentId, createCodePath(start, [ start ]));

            assert.strictEqual(result, false);
        });

        test('hasUnhandledReturnPath() clears container properties on binding reassignment', function () {
            const start = createSegment('start');

            const callbackMember = memberExpression(identifier('obj'), identifier('someFunc'));
            const operationsBySegmentId: OperationsBySegmentId = new Map([
                [
                    'start',
                    [
                        containerPropertyAssignment('obj', 'someFunc', identifier('done')),
                        bindingAssignment('obj', objectExpression([])),
                        callOperation(identifier('foo'), [
                            callbackMember
                        ])
                    ]
                ]
            ]);

            const result = analyzeOperations(operationsBySegmentId, createCodePath(start, [ start ]));

            assert.strictEqual(result, true);
        });

        test('hasUnhandledReturnPath() preserves unrelated container properties on binding reassignment', function () {
            const start = createSegment('start');

            const otherCallbackMember = memberExpression(identifier('otherObj'), identifier('someFunc'));
            const operationsBySegmentId: OperationsBySegmentId = new Map([
                [
                    'start',
                    [
                        containerPropertyAssignment('obj', 'someFunc', identifier('done')),
                        containerPropertyAssignment('otherObj', 'someFunc', identifier('done')),
                        bindingAssignment('obj', objectExpression([])),
                        callOperation(identifier('foo'), [
                            otherCallbackMember
                        ])
                    ]
                ]
            ]);

            const result = analyzeOperations(operationsBySegmentId, createCodePath(start, [ start ]));

            assert.strictEqual(result, false);
        });

        test('hasUnhandledReturnPath() treats spread callback handoffs as handled', function () {
            const start = createSegment('start');

            const spreadCallbackCall = callOperation(identifier('foo'), [ spreadElement(identifier('done')) ]);
            const operationsBySegmentId: OperationsBySegmentId = new Map([
                [
                    'start',
                    [
                        spreadCallbackCall
                    ]
                ]
            ]);

            const result = analyzeOperations(operationsBySegmentId, createCodePath(start, [ start ]));

            assert.strictEqual(result, false);
        });

        test('hasUnhandledReturnPath() ignores untracked property handoffs', function () {
            const start = createSegment('start');

            const factoryMember = memberExpression(callExpression(identifier('factory'), []), identifier('someFunc'));
            const untrackedMember = memberExpression(identifier('obj'), identifier('someFunc'));
            const operationsBySegmentId: OperationsBySegmentId = new Map([
                [
                    'start',
                    [
                        bindingAssignment('next', null),
                        callOperation(identifier('foo'), [
                            factoryMember
                        ]),
                        callOperation(identifier('foo'), [
                            untrackedMember
                        ])
                    ]
                ]
            ]);

            const result = analyzeOperations(operationsBySegmentId, createCodePath(start, [ start ]));

            assert.strictEqual(result, true);
        });
    });
});
