import type { Rule, SourceCode } from 'eslint';
import { asRuleNode } from './ast/rule-node.ts';
import { applyDestructuredValue, type DestructuringAssignment } from './destructured-bindings.ts';
import {
    applyBindingSourceValue,
    applyContainerPropertyAssignment as applyTrackedContainerPropertyAssignment,
    clonePendingPathState,
    createHandledPendingPathState,
    createInitialPendingPathState,
    getTrackedContainerPropertiesFromExpression,
    haveSamePendingPathStates,
    isTrackedCallbackCallee,
    isTrackedCallbackExpression,
    mergeIncomingPendingPathStates,
    type PendingPathState,
    type TrackedBinding
} from './tracked-callback-reference-state.ts';
import type { PathSegment } from './path-steps.ts';
import type { CompletionPath } from './try-completion-paths.ts';

type CallExpressionNode = Readonly<Parameters<Exclude<Rule.RuleListener['CallExpression'], undefined>>[0]>;

type Operation =
    {
        readonly node: Readonly<CallExpressionNode>;
        readonly type: 'call';
    } |
    {
        readonly node: Readonly<Rule.Node>;
        readonly type: 'callbackHandoff';
    } |
    {
        readonly node: Readonly<Rule.Node>;
        readonly type: 'valueHandoff';
    } |
    {
        readonly propertyName: string | undefined;
        readonly source: Readonly<Rule.Node> | null;
        readonly target: TrackedBinding;
        readonly type: 'containerPropertyAssignment';
    } |
    {
        readonly source: Readonly<Rule.Node> | null;
        readonly target: TrackedBinding;
        readonly type: 'bindingAssignment';
    } |
    DestructuringAssignment & {
        readonly type: 'destructuringAssignment';
    };

type AnalysisContext = {
    readonly callbackBinding: TrackedBinding;
    readonly codePath: CompletionPath;
    readonly operationsBySegmentId: ReadonlyMap<string, readonly Operation[]>;
    readonly sourceCode: Readonly<SourceCode>;
};

function isHandledHandoffExpression(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<Rule.Node>,
    state: Readonly<PendingPathState>
): boolean {
    if (isTrackedCallbackExpression(sourceCode, node, state)) {
        return true;
    }

    return (getTrackedContainerPropertiesFromExpression(sourceCode, node, state)?.size ?? 0) > 0;
}

function callFinishesPendingPaths(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<CallExpressionNode>,
    state: Readonly<PendingPathState>
): boolean {
    if (isTrackedCallbackCallee(sourceCode, asRuleNode(node.callee), state)) {
        return true;
    }

    return node.arguments.some(function (argument) {
        const candidate = argument.type === 'SpreadElement' ? argument.argument : argument;
        return isHandledHandoffExpression(sourceCode, asRuleNode(candidate), state);
    });
}

function handsOffCallback(
    sourceCode: Readonly<SourceCode>,
    operation: Readonly<Extract<Operation, { readonly type: 'call' | 'callbackHandoff' | 'valueHandoff'; }>>,
    state: Readonly<PendingPathState>
): boolean {
    if (operation.type === 'valueHandoff') {
        return isHandledHandoffExpression(sourceCode, operation.node, state);
    }

    return operation.type === 'callbackHandoff' || callFinishesPendingPaths(sourceCode, operation.node, state);
}

function applyOperation(
    sourceCode: Readonly<SourceCode>,
    state: Readonly<PendingPathState>,
    operation: Operation
): PendingPathState {
    if (operation.type === 'bindingAssignment') {
        return applyBindingSourceValue(sourceCode, state, operation.source, operation.target);
    }

    if (operation.type === 'destructuringAssignment') {
        return { ...state, ...applyDestructuredValue(sourceCode, state, operation) };
    }

    if (operation.type === 'containerPropertyAssignment') {
        return applyTrackedContainerPropertyAssignment(sourceCode, state, operation);
    }

    return handsOffCallback(sourceCode, operation, state)
        ? createHandledPendingPathState()
        : clonePendingPathState(state);
}

function runOperations(
    sourceCode: Readonly<SourceCode>,
    entryState: Readonly<PendingPathState>,
    operations: readonly Operation[]
): PendingPathState {
    let nextState = clonePendingPathState(entryState);

    for (const operation of operations) {
        nextState = applyOperation(sourceCode, nextState, operation);
    }

    return nextState;
}

function computeEntryState(
    callbackBinding: TrackedBinding,
    initialSegmentId: string,
    segment: PathSegment,
    exitStatesBySegmentId: ReadonlyMap<string, Readonly<PendingPathState>>
): PendingPathState {
    if (segment.id === initialSegmentId) {
        return createInitialPendingPathState(callbackBinding);
    }

    return mergeIncomingPendingPathStates(segment.prevSegments.map(function (previousSegment) {
        return exitStatesBySegmentId.get(previousSegment.id) ?? createHandledPendingPathState();
    }));
}

function segmentHasUnhandledReturnPath(
    exitStatesBySegmentId: ReadonlyMap<string, Readonly<PendingPathState>>,
    segment: PathSegment
): boolean {
    return (exitStatesBySegmentId.get(segment.id) ?? createHandledPendingPathState()).hasUnhandledPath;
}

function processPendingSegment(
    context: Readonly<AnalysisContext>,
    segment: PathSegment,
    exitStatesBySegmentId: ReadonlyMap<string, Readonly<PendingPathState>>
): Readonly<PendingPathState> {
    const entryState = computeEntryState(
        context.callbackBinding,
        context.codePath.initialSegment.id,
        segment,
        exitStatesBySegmentId
    );

    return runOperations(
        context.sourceCode,
        entryState,
        context.operationsBySegmentId.get(segment.id) ?? []
    );
}

function collectExitStates(context: Readonly<AnalysisContext>): ReadonlyMap<string, Readonly<PendingPathState>> {
    const exitStatesBySegmentId = new Map<string, Readonly<PendingPathState>>();
    let pendingSegments: ReadonlySet<PathSegment> = new Set([ context.codePath.initialSegment ]);

    function updateExitState(segment: PathSegment): boolean {
        const previousState = exitStatesBySegmentId.get(segment.id);
        const nextState = processPendingSegment(context, segment, exitStatesBySegmentId);
        exitStatesBySegmentId.set(segment.id, nextState);

        return previousState === undefined || !haveSamePendingPathStates(previousState, nextState);
    }

    while (pendingSegments.size > 0) {
        const changedSegments = Array.from(pendingSegments).filter(updateExitState);
        pendingSegments = new Set(changedSegments.flatMap(function (segment) {
            return segment.nextSegments;
        }));
    }

    return exitStatesBySegmentId;
}

export function reachesCallbackOrNeverReturns(context: Readonly<AnalysisContext>): boolean {
    return context.codePath.returnedSegments.length === 0 ||
        Array.from(collectExitStates(context).values()).some(function (state) {
            return !state.hasUnhandledPath;
        });
}

export function hasUnhandledReturnPath(context: Readonly<AnalysisContext>): boolean {
    const exitStatesBySegmentId = collectExitStates(context);

    return context.codePath.returnedSegments.some(function (segment) {
        return segmentHasUnhandledReturnPath(exitStatesBySegmentId, segment);
    });
}
