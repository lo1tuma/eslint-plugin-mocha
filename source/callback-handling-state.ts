import type { Rule } from 'eslint';
import { extractMemberExpressionPath, isConstantPath } from './ast/member-expression.ts';
import { asRuleNode } from './ast/rule-node.ts';
import { stripCallExpressions } from './mocha/name-details.ts';
import { applyDestructuredValue, type DestructuringAssignment } from './destructured-bindings.ts';
import {
    clearTrackedBinding,
    cloneTrackedContainerProperties,
    getTrackedContainerPropertiesFromExpression,
    haveSameTrackedBindings,
    haveSameTrackedContainerProperties,
    isTrackedCallbackCallee,
    isTrackedCallbackExpression,
    intersectReferenceStates,
    type TrackedBinding,
    type TrackedReferenceState
} from './tracked-callback-reference-state.ts';
import type { PathSegment } from './path-steps.ts';
import type { CompletionPath } from './try-completion-paths.ts';

const dynamicPropertyName = '<dynamic>';
const knownSingleCallbackDelegates = new Set(
    ('setImmediate setTimeout queueMicrotask process.nextTick ' +
        'global.setImmediate global.setTimeout global.queueMicrotask ' +
        'globalThis.setImmediate globalThis.setTimeout globalThis.queueMicrotask ' +
        'window.queueMicrotask')
        .split(' ')
);

type CallExpressionNode = Readonly<Parameters<Exclude<Rule.RuleListener['CallExpression'], undefined>>[0]>;
export type CallbackPathState = {
    readonly callbackHandled: boolean;
    readonly handledReferences: TrackedReferenceState;
    readonly unhandledReferences: TrackedReferenceState;
    readonly sharedHandledReferences: TrackedReferenceState;
    readonly sharedReferences: TrackedReferenceState;
};

export type CallbackHandlingOperation =
    {
        readonly node: CallExpressionNode;
        readonly type: 'call';
    } |
    {
        readonly node: Rule.Node;
        readonly propertyName: string | undefined;
        readonly source: Readonly<Rule.Node> | null;
        readonly target: TrackedBinding;
        readonly type: 'containerPropertyAssignment';
    } |
    {
        readonly node: Rule.Node;
        readonly source: Readonly<Rule.Node> | null;
        readonly target: TrackedBinding;
        readonly type: 'bindingAssignment';
    } |
    {
        readonly node: Rule.Node;
        readonly type: 'callbackHandoff';
    } |
    {
        readonly node: Rule.Node;
        readonly type: 'valueHandoff';
    } |
    DestructuringAssignment & {
        readonly node: Rule.Node;
        readonly type: 'destructuringAssignment';
    };

type ReferenceAssignment = Extract<CallbackHandlingOperation, {
    readonly type: 'bindingAssignment' | 'containerPropertyAssignment' | 'destructuringAssignment';
}>;
export type CallbackHandlingContext = {
    readonly callbackBinding: TrackedBinding;
    readonly codePath: CompletionPath;
    readonly operationsBySegmentId: ReadonlyMap<string, readonly CallbackHandlingOperation[]>;
    readonly sourceCode: Readonly<Rule.RuleContext['sourceCode']>;
};

function createEmptyReferenceState(): TrackedReferenceState {
    return { aliasBindings: new Set(), containerPropertiesByBinding: new Map() };
}

function createInitialPathState(callbackBinding: TrackedBinding): CallbackPathState {
    const initialReferences = {
        aliasBindings: new Set([ callbackBinding ]),
        containerPropertiesByBinding: new Map()
    };
    return {
        callbackHandled: false,
        handledReferences: createEmptyReferenceState(),
        unhandledReferences: initialReferences,
        sharedHandledReferences: createEmptyReferenceState(),
        sharedReferences: initialReferences
    };
}

function cloneReferenceState(state: Readonly<TrackedReferenceState>): TrackedReferenceState {
    return {
        aliasBindings: new Set(state.aliasBindings),
        containerPropertiesByBinding: cloneTrackedContainerProperties(state.containerPropertiesByBinding)
    };
}

export function clonePathState(state: Readonly<CallbackPathState>): CallbackPathState {
    return {
        callbackHandled: state.callbackHandled,
        handledReferences: cloneReferenceState(state.handledReferences),
        unhandledReferences: cloneReferenceState(state.unhandledReferences),
        sharedHandledReferences: cloneReferenceState(state.sharedHandledReferences),
        sharedReferences: cloneReferenceState(state.sharedReferences)
    };
}

function areReferenceStatesSame(
    left: Readonly<TrackedReferenceState>,
    right: Readonly<TrackedReferenceState>
): boolean {
    return haveSameTrackedBindings(left.aliasBindings, right.aliasBindings) &&
        haveSameTrackedContainerProperties(
            left.containerPropertiesByBinding,
            right.containerPropertiesByBinding
        );
}

export function arePathStatesSame(
    left: Readonly<CallbackPathState> | undefined,
    right: Readonly<CallbackPathState>
): boolean {
    return left?.callbackHandled === right.callbackHandled &&
        areReferenceStatesSame(left.handledReferences, right.handledReferences) &&
        areReferenceStatesSame(left.unhandledReferences, right.unhandledReferences) &&
        areReferenceStatesSame(left.sharedHandledReferences, right.sharedHandledReferences) &&
        areReferenceStatesSame(left.sharedReferences, right.sharedReferences);
}

function addAliasBindingReferenceState(
    state: Readonly<TrackedReferenceState>,
    target: TrackedBinding
): TrackedReferenceState {
    return {
        ...state,
        aliasBindings: new Set([ ...state.aliasBindings, target ])
    };
}

function addContainerPropertyReferenceState(
    state: Readonly<TrackedReferenceState>,
    target: TrackedBinding,
    trackedProperties: ReadonlySet<string>
): TrackedReferenceState {
    return {
        ...state,
        containerPropertiesByBinding: new Map([
            ...state.containerPropertiesByBinding,
            [ target, new Set(trackedProperties) ]
        ])
    };
}

function updateBindingReferenceState(
    sourceCode: Readonly<Rule.RuleContext['sourceCode']>,
    state: Readonly<TrackedReferenceState>,
    operation: Readonly<Extract<CallbackHandlingOperation, { readonly type: 'bindingAssignment'; }>>
): TrackedReferenceState {
    const { source, target } = operation;
    const clearedState = clearTrackedBinding(state, target);

    if (source === null) {
        return clearedState;
    }

    if (isTrackedCallbackExpression(sourceCode, source, state)) {
        return addAliasBindingReferenceState(clearedState, target);
    }

    const trackedProperties = getTrackedContainerPropertiesFromExpression(sourceCode, source, state);

    return trackedProperties === undefined
        ? clearedState
        : addContainerPropertyReferenceState(clearedState, target, trackedProperties);
}

function updateContainerPropertyReferenceState(
    sourceCode: Readonly<Rule.RuleContext['sourceCode']>,
    state: Readonly<TrackedReferenceState>,
    operation: Readonly<Extract<CallbackHandlingOperation, { readonly type: 'containerPropertyAssignment'; }>>
): TrackedReferenceState {
    const nextState = cloneReferenceState(state);
    const trackedProperty = operation.propertyName ?? dynamicPropertyName;
    const nextProperties = new Set(nextState.containerPropertiesByBinding.get(operation.target));

    nextProperties.delete(trackedProperty);

    if (operation.source !== null && isTrackedCallbackExpression(sourceCode, operation.source, nextState)) {
        nextProperties.add(trackedProperty);
    }

    if (nextProperties.size > 0) {
        return {
            ...nextState,
            containerPropertiesByBinding: new Map([
                ...nextState.containerPropertiesByBinding,
                [ operation.target, nextProperties ]
            ])
        };
    }

    return {
        ...nextState,
        containerPropertiesByBinding: new Map(
            Array.from(nextState.containerPropertiesByBinding).filter(function ([ binding ]) {
                return binding !== operation.target;
            })
        )
    };
}

function getNormalizedCallPath(
    sourceCode: Readonly<Rule.RuleContext['sourceCode']>,
    node: Readonly<Rule.Node>
): string | undefined {
    const callPath = extractMemberExpressionPath(sourceCode, node);

    if (!isConstantPath(callPath)) {
        return undefined;
    }

    return stripCallExpressions(callPath).join('.');
}

function isKnownSingleCallbackDelegateCall(
    sourceCode: Readonly<Rule.RuleContext['sourceCode']>,
    node: Readonly<CallExpressionNode>,
    state: Readonly<TrackedReferenceState>
): boolean {
    const normalizedCallPath = String(getNormalizedCallPath(sourceCode, asRuleNode(node.callee)));

    if (!knownSingleCallbackDelegates.has(normalizedCallPath)) {
        return false;
    }

    return node.arguments.some(function (argument) {
        const candidate = argument.type === 'SpreadElement' ? argument.argument : argument;
        return isTrackedCallbackExpression(sourceCode, asRuleNode(candidate), state);
    });
}

function isCallbackHandlingCall(
    sourceCode: Readonly<Rule.RuleContext['sourceCode']>,
    operation: Readonly<Extract<CallbackHandlingOperation, { readonly type: 'call'; }>>,
    state: Readonly<TrackedReferenceState>
): boolean {
    return isTrackedCallbackCallee(sourceCode, asRuleNode(operation.node.callee), state) ||
        isKnownSingleCallbackDelegateCall(sourceCode, operation.node, state);
}

function mergeAliasBindings(states: readonly Readonly<TrackedReferenceState>[]): Set<TrackedBinding> {
    const aliasBindings = new Set<TrackedBinding>();

    for (const state of states) {
        for (const binding of state.aliasBindings) {
            aliasBindings.add(binding);
        }
    }

    return aliasBindings;
}

function mergeContainerProperties(
    states: readonly Readonly<TrackedReferenceState>[]
): Map<TrackedBinding, Set<string>> {
    const containerPropertiesByBinding = new Map<TrackedBinding, Set<string>>();

    for (const state of states) {
        for (const [ binding, properties ] of state.containerPropertiesByBinding) {
            const currentProperties = containerPropertiesByBinding.get(binding) ?? new Set<string>();

            for (const property of properties) {
                currentProperties.add(property);
            }

            containerPropertiesByBinding.set(binding, currentProperties);
        }
    }

    return containerPropertiesByBinding;
}

function mergeReferenceStates(
    states: readonly Readonly<TrackedReferenceState>[]
): TrackedReferenceState {
    return {
        aliasBindings: mergeAliasBindings(states),
        containerPropertiesByBinding: mergeContainerProperties(states)
    };
}

function intersectReferences(states: readonly Readonly<TrackedReferenceState>[]): TrackedReferenceState {
    const [ firstState, ...otherStates ] = states;
    return firstState === undefined
        ? createEmptyReferenceState()
        : intersectReferenceStates([ firstState, ...otherStates ]);
}

function markCallbackHandled(
    state: Readonly<CallbackPathState>,
    newlyHandledReferences: Readonly<TrackedReferenceState>
): CallbackPathState {
    return {
        callbackHandled: true,
        handledReferences: mergeReferenceStates([
            state.handledReferences,
            state.unhandledReferences
        ]),
        unhandledReferences: cloneReferenceState(state.unhandledReferences),
        sharedHandledReferences: intersectReferences(
            state.callbackHandled
                ? [ state.sharedHandledReferences, newlyHandledReferences ]
                : [ newlyHandledReferences ]
        ),
        sharedReferences: cloneReferenceState(state.sharedReferences)
    };
}

function applyCall(
    sourceCode: Readonly<Rule.RuleContext['sourceCode']>,
    state: Readonly<CallbackPathState>,
    operation: Readonly<Extract<CallbackHandlingOperation, { readonly type: 'call'; }>>
): CallbackPathState {
    if (isCallbackHandlingCall(sourceCode, operation, state.sharedReferences)) {
        return markCallbackHandled(state, state.sharedReferences);
    }

    return isCallbackHandlingCall(sourceCode, operation, state.unhandledReferences)
        ? markCallbackHandled(state, state.unhandledReferences)
        : clonePathState(state);
}

function applyReferenceAssignment(
    sourceCode: Readonly<Rule.RuleContext['sourceCode']>,
    state: Readonly<TrackedReferenceState>,
    operation: Readonly<ReferenceAssignment>
): TrackedReferenceState {
    if (operation.type === 'bindingAssignment') {
        return updateBindingReferenceState(sourceCode, state, operation);
    }

    if (operation.type === 'containerPropertyAssignment') {
        return updateContainerPropertyReferenceState(sourceCode, state, operation);
    }

    return applyDestructuredValue(sourceCode, state, operation);
}

export function updatePathState(
    sourceCode: Readonly<Rule.RuleContext['sourceCode']>,
    state: Readonly<CallbackPathState>,
    operation: Readonly<CallbackHandlingOperation>
): CallbackPathState {
    if (operation.type === 'callbackHandoff' || operation.type === 'valueHandoff') {
        return markCallbackHandled(state, state.sharedReferences);
    }

    if (operation.type === 'call') {
        return applyCall(sourceCode, state, operation);
    }

    return {
        callbackHandled: state.callbackHandled,
        handledReferences: applyReferenceAssignment(sourceCode, state.handledReferences, operation),
        unhandledReferences: applyReferenceAssignment(sourceCode, state.unhandledReferences, operation),
        sharedHandledReferences: applyReferenceAssignment(sourceCode, state.sharedHandledReferences, operation),
        sharedReferences: applyReferenceAssignment(sourceCode, state.sharedReferences, operation)
    };
}

export function isRepeatedCallbackHandlingCall(
    sourceCode: Readonly<Rule.RuleContext['sourceCode']>,
    state: Readonly<CallbackPathState>,
    operation: Readonly<CallbackHandlingOperation>
): boolean {
    return operation.type === 'call' && isCallbackHandlingCall(sourceCode, operation, state.handledReferences);
}

function repeatsCallbackOnEveryHandledPath(
    sourceCode: Readonly<Rule.RuleContext['sourceCode']>,
    state: Readonly<CallbackPathState>,
    operation: Readonly<CallbackHandlingOperation>
): boolean {
    return operation.type === 'call' && isCallbackHandlingCall(sourceCode, operation, state.sharedHandledReferences);
}

export function getCodeAfterCallbackHandlingNode(
    sourceCode: Readonly<Rule.RuleContext['sourceCode']>,
    state: Readonly<CallbackPathState>,
    operation: Readonly<CallbackHandlingOperation>
): Rule.Node | undefined {
    if (operation.type === 'callbackHandoff' || operation.type === 'valueHandoff') {
        return undefined;
    }

    return state.callbackHandled && !repeatsCallbackOnEveryHandledPath(sourceCode, state, operation)
        ? operation.node
        : undefined;
}

export function mergePathStates(states: readonly Readonly<CallbackPathState>[]): CallbackPathState {
    const handledStates = states.filter(function (state) {
        return state.callbackHandled;
    });
    return {
        callbackHandled: handledStates.length > 0,
        handledReferences: mergeReferenceStates(states.map(function (state) {
            return state.handledReferences;
        })),
        unhandledReferences: mergeReferenceStates(states.map(function (state) {
            return state.unhandledReferences;
        })),
        sharedHandledReferences: intersectReferences(handledStates.map(function (state) {
            return state.sharedHandledReferences;
        })),
        sharedReferences: intersectReferences(states.map(function (state) {
            return state.sharedReferences;
        }))
    };
}

function mergeIncomingPathStates(
    callbackBinding: TrackedBinding,
    previousStates: readonly Readonly<CallbackPathState>[]
): CallbackPathState {
    return previousStates.length === 0
        ? createInitialPathState(callbackBinding)
        : mergePathStates(previousStates);
}

export function createEntryState(
    context: Readonly<CallbackHandlingContext>,
    segment: PathSegment,
    exitStatesBySegmentId: ReadonlyMap<string, Readonly<CallbackPathState>>
): CallbackPathState {
    if (segment.id === context.codePath.initialSegment.id) {
        return createInitialPathState(context.callbackBinding);
    }

    return mergeIncomingPathStates(
        context.callbackBinding,
        segment.prevSegments.flatMap(function (previousSegment) {
            return exitStatesBySegmentId.get(previousSegment.id) ?? [];
        })
    );
}
