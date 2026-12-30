import type { Rule } from 'eslint';
import type { CallbackHandlingContext, CallbackHandlingOperation } from './callback-handling-state.ts';
import { hasUnhandledReturnPath, reachesCallbackOrNeverReturns } from './done-callback-paths.ts';

type FunctionNodes = ReadonlySet<Rule.Node>;
type OperationsBySegmentId = CallbackHandlingContext['operationsBySegmentId'];
type FindHandedOffValues = (operation: Readonly<CallbackHandlingOperation>) => readonly Rule.Node[] | undefined;
type FunctionCheck = (callbackFunction: Readonly<CallbackFunction>, completingFunctions: FunctionNodes) => boolean;

export type CallbackFunction = CallbackHandlingContext & { readonly functionNode: Rule.Node; };

export function selectCompletedOperations(
    operationsBySegmentId: OperationsBySegmentId,
    completingFunctions: FunctionNodes,
    findHandedOffValues: FindHandedOffValues
): OperationsBySegmentId {
    function isCompleted(operation: Readonly<CallbackHandlingOperation>): boolean {
        const values = findHandedOffValues(operation);
        return values === undefined || values.some(function (value) {
            return completingFunctions.has(value);
        });
    }

    return new Map(
        Array.from(operationsBySegmentId, function ([ segmentId, operations ]) {
            return [ segmentId, operations.filter(isCompleted) ] as const;
        })
    );
}

function getFunctionNodes(functions: readonly Readonly<CallbackFunction>[]): FunctionNodes {
    return new Set(functions.map(function ({ functionNode }) {
        return functionNode;
    }));
}

function selectFunctionsReachingCallback(
    candidates: readonly Readonly<CallbackFunction>[],
    reachesCallback: FunctionCheck,
    knownFunctions: FunctionNodes
): readonly Readonly<CallbackFunction>[] {
    const reaching = candidates.filter(function (candidate) {
        return reachesCallback(candidate, knownFunctions);
    });
    return reaching.length === knownFunctions.size
        ? reaching
        : selectFunctionsReachingCallback(candidates, reachesCallback, getFunctionNodes(reaching));
}

export function findCompletingFunctions(
    functions: readonly Readonly<CallbackFunction>[],
    findHandedOffValues: FindHandedOffValues
): FunctionNodes {
    function assumeCompletion(
        callbackFunction: Readonly<CallbackFunction>,
        completingFunctions: FunctionNodes
    ): CallbackFunction {
        const operationsBySegmentId = selectCompletedOperations(
            callbackFunction.operationsBySegmentId,
            completingFunctions,
            findHandedOffValues
        );
        return { ...callbackFunction, operationsBySegmentId };
    }

    function reachesCallback(candidate: Readonly<CallbackFunction>, completingFunctions: FunctionNodes): boolean {
        return reachesCallbackOrNeverReturns(assumeCompletion(candidate, completingFunctions));
    }

    const functionNodes = getFunctionNodes(functions);
    const completingEveryPath = functions.filter(function (candidate) {
        return !hasUnhandledReturnPath(assumeCompletion(candidate, functionNodes));
    });
    const completing = selectFunctionsReachingCallback(completingEveryPath, reachesCallback, new Set());
    return completing.length === functions.length
        ? functionNodes
        : findCompletingFunctions(completing, findHandedOffValues);
}
