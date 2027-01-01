import type { Rule } from 'eslint';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import { findThisOwner } from '../ast/scope.ts';
import type { CallbackHandlingOperation } from '../callback-handling-state.ts';
import { reduceWithArgs } from '../list.ts';
import { isThisSkipCall } from '../mocha/skip-member.ts';
import { createCallbackAssignmentVisitors } from './callback-assignments.ts';
import { createCallbackHandoffs } from './callback-handoffs.ts';
import { createValueHandoffVisitors, findConstructionValues, isHandedOffInPlace } from './handed-off-values.ts';
import {
    createTrackedCallbackFunction,
    isDirectTrackedCallbackFunction,
    type TrackedCallbackFunction
} from './tracked-callback-function.ts';

type CallbackTrackingOptions = {
    readonly ignorePending: boolean;
    readonly onTrackedFunctionEnd: (trackedFunction: Readonly<TrackedCallbackFunction>) => void;
    readonly trackHandledCallbackArguments: boolean;
};
function pushSegmentOperation(
    operationsBySegmentId: ReadonlyMap<string, readonly CallbackHandlingOperation[]>,
    segment: Readonly<Rule.CodePathSegment>,
    operation: Readonly<CallbackHandlingOperation>
): ReadonlyMap<string, readonly CallbackHandlingOperation[]> {
    const operations = operationsBySegmentId.get(segment.id);

    if (operations === undefined) {
        return new Map([
            ...operationsBySegmentId,
            [ segment.id, [ operation ] ]
        ]);
    }

    return new Map([
        ...operationsBySegmentId,
        [ segment.id, [ ...operations, operation ] ]
    ]);
}

function recordThrowPoint(trackedFunction: Readonly<TrackedCallbackFunction> | undefined, node: Rule.Node): void {
    if (trackedFunction === undefined) {
        return;
    }

    const { currentSegments, operationsBySegmentId, tryCompletions } = trackedFunction;
    Array.from(currentSegments).forEach(function (segment, parallelPath) {
        const precedingOperations = operationsBySegmentId.get(segment.id)?.length ?? 0;
        tryCompletions.recordThrowPoint(segment, { node, parallelPath, precedingOperations });
    });
}

function findInheritedCallbackBinding(
    trackedFunctions: ReadonlyMap<Rule.CodePath | null, TrackedCallbackFunction | undefined>,
    codePath: Readonly<Rule.CodePath> | null
): TrackedCallbackFunction['callbackBinding'] | undefined {
    return codePath?.origin === 'class-field-initializer'
        ? findInheritedCallbackBinding(trackedFunctions, codePath.upper)
        : trackedFunctions.get(codePath)?.callbackBinding;
}

export function createTrackedCallbackVisitors(
    context: Readonly<Rule.RuleContext>,
    callbackTrackingOptions: Readonly<CallbackTrackingOptions>
): Readonly<Rule.RuleListener> {
    const trackedCallbackNodes = new WeakSet<Rule.Node>();
    const callbackHandoffs = createCallbackHandoffs(context.sourceCode);
    const trackedFunctions = new Map<Rule.CodePath | null, TrackedCallbackFunction | undefined>();
    let currentCodePath: Rule.CodePath | null = null;

    function updateCurrentTrackedFunction(
        updateTrackedFunction: (trackedFunction: Readonly<TrackedCallbackFunction>) => TrackedCallbackFunction
    ): void {
        const trackedFunction = trackedFunctions.get(currentCodePath);

        if (trackedFunction !== undefined) {
            trackedFunctions.set(currentCodePath, updateTrackedFunction(trackedFunction));
        }
    }

    function recordOperation(operation: Readonly<CallbackHandlingOperation>): void {
        updateCurrentTrackedFunction(function (trackedFunction) {
            return {
                ...trackedFunction,
                operationsBySegmentId: reduceWithArgs(
                    Array.from(trackedFunction.currentSegments),
                    pushSegmentOperation,
                    trackedFunction.operationsBySegmentId,
                    operation
                )
            };
        });
    }

    function recordValueHandoff(value: Rule.Node): void {
        if (callbackTrackingOptions.trackHandledCallbackArguments) {
            recordOperation(callbackHandoffs.handOffValue(value));
            recordOperation({ node: value, type: 'valueHandoff' });
        }
    }

    function recordValueInPlace(value: Rule.Node): void {
        const trackedFunction = trackedFunctions.get(currentCodePath);

        if (
            trackedFunction !== undefined &&
            isHandedOffInPlace(context.sourceCode, value, trackedFunction.callbackBinding)
        ) {
            recordValueHandoff(value);
        }
    }

    function skipsMochaCallback(node: Readonly<Rule.Node>): boolean {
        return isThisSkipCall(node) && trackedCallbackNodes.has(findThisOwner(context.sourceCode, node));
    }

    return createMochaVisitors(context, {
        testCaseCallback(visitorContext) {
            if (visitorContext.modifier === 'pending' && callbackTrackingOptions.ignorePending) {
                return;
            }

            trackedCallbackNodes.add(visitorContext.node);
        },

        hookCallback(visitorContext) {
            trackedCallbackNodes.add(visitorContext.node);
        },

        onCodePathStart(codePath, node) {
            const trackedFunction = createTrackedCallbackFunction({
                sourceCode: context.sourceCode,
                trackedCallbackNodes,
                inheritedCallbackBinding: findInheritedCallbackBinding(trackedFunctions, codePath.upper),
                codePath,
                node
            });

            trackedFunctions.set(codePath, trackedFunction);
            currentCodePath = codePath;
        },

        onCodePathEnd(codePath, node) {
            const trackedFunction = trackedFunctions.get(codePath);
            currentCodePath = codePath.upper;

            if (trackedFunction !== undefined) {
                const completedFunction = {
                    ...trackedFunction,
                    ...trackedFunction.tryCompletions.separateCompletions(
                        codePath,
                        trackedFunction.operationsBySegmentId
                    )
                };
                callbackHandoffs.recordFunction(completedFunction);
                callbackTrackingOptions.onTrackedFunctionEnd(
                    isDirectTrackedCallbackFunction(completedFunction) ?
                        {
                            ...completedFunction,
                            operationsBySegmentId: callbackHandoffs.findCompletedOperations(completedFunction)
                        } :
                        completedFunction
                );
            }

            recordValueInPlace(node);
        },

        onCodePathSegmentStart(segment, node) {
            trackedFunctions.get(currentCodePath)?.tryCompletions.recordStart(segment, node);
            updateCurrentTrackedFunction(function (trackedFunction) {
                return {
                    ...trackedFunction,
                    currentSegments: new Set([ ...trackedFunction.currentSegments, segment ])
                };
            });
        },

        onCodePathSegmentEnd(segment, node) {
            trackedFunctions.get(currentCodePath)?.tryCompletions.recordEnd(segment, node);
            updateCurrentTrackedFunction(function (trackedFunction) {
                return {
                    ...trackedFunction,
                    currentSegments: new Set(
                        Array.from(trackedFunction.currentSegments).filter(function (currentSegment) {
                            return currentSegment !== segment;
                        })
                    )
                };
            });
        },

        'ReturnStatement:exit'() {
            const trackedFunction = trackedFunctions.get(currentCodePath);
            trackedFunction?.currentSegments.forEach(trackedFunction.tryCompletions.recordReturn);
        },

        'MemberExpression:exit'(node) {
            recordThrowPoint(trackedFunctions.get(currentCodePath), node);
        },

        'NewExpression:exit'(node) {
            recordThrowPoint(trackedFunctions.get(currentCodePath), node);
            findConstructionValues(context.sourceCode, node).forEach(recordValueHandoff);
        },

        'ImportExpression:exit'(node) {
            recordThrowPoint(trackedFunctions.get(currentCodePath), node);
        },

        'CallExpression:exit'(node) {
            recordThrowPoint(trackedFunctions.get(currentCodePath), node);

            if (callbackTrackingOptions.trackHandledCallbackArguments) {
                recordOperation(
                    skipsMochaCallback(node)
                        ? { node, type: 'callbackHandoff' }
                        : callbackHandoffs.handOffCall(node)
                );
            }

            recordOperation({ node, type: 'call' });
        },

        ...createCallbackAssignmentVisitors(context.sourceCode, recordOperation),
        ...createValueHandoffVisitors(recordValueInPlace)
    });
}
