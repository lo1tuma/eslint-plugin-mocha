import type { Rule, SourceCode } from 'eslint';
import type { CallbackHandlingContext, CallbackHandlingOperation } from '../callback-handling-state.ts';
import {
    type CallbackFunction,
    findCompletingFunctions,
    selectCompletedOperations
} from '../completing-functions.ts';
import type { TrackedBinding } from '../tracked-callback-reference-state.ts';
import { findCalledOrPassedValues, findHandedOffValues } from './handed-off-values.ts';

type CallExpression = Readonly<Parameters<Exclude<Rule.RuleListener['CallExpression'], undefined>>[0]>;
type CallbackPaths = Pick<CallbackHandlingContext, 'callbackBinding' | 'codePath' | 'operationsBySegmentId'>;
type NestedFunction = CallbackPaths & { readonly functionNode: Rule.Node; };

export type CallbackHandoffs = {
    readonly handOffCall: (node: CallExpression) => CallbackHandlingOperation;
    readonly handOffValue: (value: Rule.Node) => CallbackHandlingOperation;
    readonly recordFunction: (nestedFunction: Readonly<NestedFunction>) => void;
    readonly findCompletedOperations: (paths: Readonly<CallbackPaths>) => CallbackPaths['operationsBySegmentId'];
};

export function createCallbackHandoffs(sourceCode: Readonly<SourceCode>): CallbackHandoffs {
    const valuesByOperation = new WeakMap<Readonly<CallbackHandlingOperation>, readonly Rule.Node[]>();
    const functionsByBinding = new Map<TrackedBinding, readonly CallbackFunction[]>();

    function getFunctions(callbackBinding: TrackedBinding): readonly CallbackFunction[] {
        return functionsByBinding.get(callbackBinding) ?? [];
    }

    function getHandedOffValues(operation: Readonly<CallbackHandlingOperation>): readonly Rule.Node[] | undefined {
        return valuesByOperation.get(operation);
    }

    function createHandoff(node: Rule.Node, values: readonly Rule.Node[]): CallbackHandlingOperation {
        const operation = { node, type: 'callbackHandoff' } as const;
        valuesByOperation.set(operation, values);
        return operation;
    }

    return {
        handOffCall(node) {
            return createHandoff(node, findCalledOrPassedValues(sourceCode, node));
        },
        handOffValue(value) {
            return createHandoff(value, findHandedOffValues(sourceCode, value));
        },
        recordFunction({ functionNode, callbackBinding, codePath, operationsBySegmentId }) {
            functionsByBinding.set(callbackBinding, [
                ...getFunctions(callbackBinding),
                { functionNode, callbackBinding, codePath, operationsBySegmentId, sourceCode }
            ]);
        },
        findCompletedOperations({ callbackBinding, operationsBySegmentId }) {
            return selectCompletedOperations(
                operationsBySegmentId,
                findCompletingFunctions(getFunctions(callbackBinding), getHandedOffValues),
                getHandedOffValues
            );
        }
    };
}
