import type { Rule, SourceCode } from 'eslint';
import { asRuleNode } from './ast/rule-node.ts';
import {
    applyBindingSourceValue,
    applyContainerPropertyAssignment as applyTrackedContainerPropertyAssignment,
    clonePendingPathState,
    createHandledPendingPathState,
    createInitialPendingPathState,
    getTrackedContainerPropertiesFromExpression,
    haveSamePendingPathStates,
    isTrackedCallbackExpression,
    mergeIncomingPendingPathStates,
    type PendingPathState,
    type TrackedBinding
} from './tracked-callback-reference-state.ts';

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
        readonly propertyName: string | undefined;
        readonly source: Readonly<Rule.Node> | null;
        readonly target: TrackedBinding;
        readonly type: 'containerPropertyAssignment';
    } |
    {
        readonly source: Readonly<Rule.Node> | null;
        readonly target: TrackedBinding;
        readonly type: 'bindingAssignment';
    };

type AnalysisContext = {
    readonly callbackBinding: TrackedBinding;
    readonly codePath: Readonly<Rule.CodePath>;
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
    if (isTrackedCallbackExpression(sourceCode, asRuleNode(node.callee), state)) {
        return true;
    }

    return node.arguments.some(function (argument) {
        const candidate = argument.type === 'SpreadElement' ? argument.argument : argument;
        return isHandledHandoffExpression(sourceCode, asRuleNode(candidate), state);
    });
}

function applyBindingAssignment(
    sourceCode: Readonly<SourceCode>,
    state: Readonly<PendingPathState>,
    operation: Extract<Operation, { readonly type: 'bindingAssignment'; }>
): PendingPathState {
    const nextState = {
        ...state,
        aliasBindings: new Set(
            Array.from(state.aliasBindings).filter(function (binding) {
                return binding !== operation.target;
            })
        ),
        containerPropertiesByBinding: new Map(
            Array.from(state.containerPropertiesByBinding).filter(function ([ binding ]) {
                return binding !== operation.target;
            })
        )
    };

    return applyBindingSourceValue(sourceCode, nextState, operation.source, operation.target);
}

function applyOperation(
    sourceCode: Readonly<SourceCode>,
    state: Readonly<PendingPathState>,
    operation: Operation
): PendingPathState {
    if (operation.type === 'callbackHandoff') {
        return createHandledPendingPathState();
    }

    if (operation.type === 'bindingAssignment') {
        return applyBindingAssignment(sourceCode, state, operation);
    }

    if (operation.type === 'call') {
        return callFinishesPendingPaths(sourceCode, operation.node, state)
            ? createHandledPendingPathState()
            : clonePendingPathState(state);
    }

    return applyTrackedContainerPropertyAssignment(sourceCode, state, operation);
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
    segment: Readonly<Rule.CodePathSegment>,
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
    segment: Readonly<Rule.CodePathSegment>
): boolean {
    return (exitStatesBySegmentId.get(segment.id) ?? createHandledPendingPathState()).hasUnhandledPath;
}

function processPendingSegment(
    context: Readonly<AnalysisContext>,
    segment: Readonly<Rule.CodePathSegment>,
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
    let pendingSegments: ReadonlySet<Rule.CodePathSegment> = new Set([ context.codePath.initialSegment ]);

    function updateExitState(segment: Readonly<Rule.CodePathSegment>): boolean {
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

export function hasUnhandledReturnPath(context: Readonly<AnalysisContext>): boolean {
    const exitStatesBySegmentId = collectExitStates(context);

    return context.codePath.returnedSegments.some(function (segment) {
        return segmentHasUnhandledReturnPath(exitStatesBySegmentId, segment);
    });
}
