import type { Rule } from 'eslint';
import { type AnyFunction, isFunction } from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import type { CallbackHandlingOperation } from '../callback-handling-state.ts';
import { getIdentifierCallbackParameter } from '../mocha/callback-parameter.ts';
import { getTrackedBinding, type TrackedBinding } from '../tracked-callback-reference-state.ts';
import {
    type CompletionPath,
    createTryCompletionRecorder,
    type TryCompletionRecorder
} from '../try-completion-paths.ts';

type TrackedCallbackFunctionBase = {
    readonly callbackBinding: TrackedBinding;
    readonly functionNode: Readonly<AnyFunction>;
    readonly codePath: CompletionPath;
    readonly tryCompletions: TryCompletionRecorder;
    readonly currentSegments: ReadonlySet<Rule.CodePathSegment>;
    readonly operationsBySegmentId: ReadonlyMap<string, readonly CallbackHandlingOperation[]>;
};
export type DirectTrackedCallbackFunction = TrackedCallbackFunctionBase & {
    readonly callbackName: string;
    readonly callbackNode: Rule.Node;
};
type InheritedTrackedCallbackFunction = TrackedCallbackFunctionBase & {
    readonly callbackName: undefined;
    readonly callbackNode: undefined;
};
export type TrackedCallbackFunction = DirectTrackedCallbackFunction | InheritedTrackedCallbackFunction;

type TrackedCallbackFunctionContext = {
    readonly codePath: Readonly<Rule.CodePath>;
    readonly inheritedCallbackBinding: TrackedBinding | undefined;
    readonly node: Readonly<Rule.Node>;
    readonly sourceCode: Readonly<Rule.RuleContext['sourceCode']>;
    readonly trackedCallbackNodes: Readonly<WeakSet<Rule.Node>>;
};

export function createTrackedCallbackFunction(
    trackedCallbackFunctionContext: Readonly<TrackedCallbackFunctionContext>
): TrackedCallbackFunction | undefined {
    const {
        sourceCode,
        trackedCallbackNodes,
        inheritedCallbackBinding,
        codePath,
        node
    } = trackedCallbackFunctionContext;

    if (!isFunction(node)) {
        return undefined;
    }

    const callbackParameter = trackedCallbackNodes.has(node) ? getIdentifierCallbackParameter(node) : undefined;

    if (callbackParameter !== undefined) {
        return {
            callbackBinding: getTrackedBinding(sourceCode, callbackParameter),
            functionNode: node,
            callbackName: callbackParameter.name,
            callbackNode: asRuleNode(callbackParameter),
            codePath,
            tryCompletions: createTryCompletionRecorder(),
            currentSegments: new Set(),
            operationsBySegmentId: new Map()
        };
    }

    if (inheritedCallbackBinding === undefined) {
        return undefined;
    }

    return {
        callbackBinding: inheritedCallbackBinding,
        functionNode: node,
        callbackName: undefined,
        callbackNode: undefined,
        codePath,
        tryCompletions: createTryCompletionRecorder(),
        currentSegments: new Set(),
        operationsBySegmentId: new Map()
    };
}

export function isDirectTrackedCallbackFunction(
    trackedFunction: Readonly<TrackedCallbackFunction>
): trackedFunction is Readonly<DirectTrackedCallbackFunction> {
    return trackedFunction.callbackName !== undefined;
}
