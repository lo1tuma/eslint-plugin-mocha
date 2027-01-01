import type { Rule } from 'eslint';
import {
    arePathStatesSame,
    type CallbackHandlingContext,
    type CallbackHandlingOperation,
    type CallbackPathState,
    clonePathState,
    collectEntryStates,
    updatePathState
} from './callback-handling-state.ts';
import { enqueueNextSegments } from './segment-queue.ts';
import type { PathSegment } from './path-steps.ts';

type PathState = CallbackPathState;
export type StateReduction = (states: readonly PathState[]) => readonly PathState[];
type PendingSegmentCollection = {
    readonly exitStatesBySegmentId: ReadonlyMap<string, readonly PathState[]>;
    readonly stateCount: number;
    readonly pendingSegments: readonly PathSegment[];
    readonly queuedSegmentIds: ReadonlySet<string>;
    readonly reportedNodeSet: WeakSet<Rule.Node>;
    readonly reportedNodes: readonly Rule.Node[];
};
type PendingSegmentCollectionWithPendingSegments = PendingSegmentCollection & {
    readonly pendingSegments: readonly [PathSegment, ...readonly PathSegment[]];
};
type SegmentVisit = {
    readonly exitState: PathState;
    readonly reportedNodes: readonly Rule.Node[];
};
type ReportedNodeSelector = (
    context: Readonly<CallbackHandlingContext>,
    pathState: Readonly<PathState>,
    operation: Readonly<CallbackHandlingOperation>
) => Rule.Node | undefined;
type PathAnalysis = {
    readonly reduceStates: StateReduction;
    readonly stateLimit: number;
    readonly selectReportedNode: ReportedNodeSelector;
};

const separateStateLimit = 16;

function collectSegmentReportedNodes(
    context: Readonly<CallbackHandlingContext>,
    entryState: PathState,
    segment: PathSegment,
    selectReportedNode: ReportedNodeSelector
): SegmentVisit {
    const reportedNodes: Rule.Node[] = [];
    let nextState = clonePathState(entryState);
    const operations = context.operationsBySegmentId.get(segment.id) ?? [];

    for (const operation of operations) {
        const reportedNode = selectReportedNode(context, nextState, operation);

        if (reportedNode !== undefined) {
            reportedNodes.push(reportedNode);
        }

        nextState = updatePathState(context.sourceCode, nextState, operation);
    }

    return { exitState: nextState, reportedNodes };
}

function recordReportedNodes(
    reportedNodes: readonly Rule.Node[],
    reportedNodeSet: WeakSet<Rule.Node>,
    segmentReportedNodes: readonly Rule.Node[]
): readonly Rule.Node[] {
    let nextReportedNodes = reportedNodes;

    segmentReportedNodes.forEach(function recordReportedNode(reportedNode) {
        if (!reportedNodeSet.has(reportedNode)) {
            reportedNodeSet.add(reportedNode);
            nextReportedNodes = [ ...nextReportedNodes, reportedNode ];
        }
    });

    return nextReportedNodes;
}

function keepDistinctStates(states: readonly PathState[]): readonly PathState[] {
    return states.filter(function (state, index) {
        return states.findIndex(function (otherState) {
            return arePathStatesSame(otherState, state);
        }) === index;
    });
}

function keepAllStates(states: readonly PathState[]): readonly PathState[] {
    return states;
}

function areStateListsSame(left: readonly PathState[], right: readonly PathState[]): boolean {
    return right.every(function (state, index) {
        return arePathStatesSame(left[index], state);
    });
}

function continueWithExitStates(
    collection: Readonly<PendingSegmentCollection>,
    segment: PathSegment,
    exitStates: readonly PathState[]
): PendingSegmentCollection {
    const [ pendingSegments, queuedSegmentIds ] = enqueueNextSegments(
        segment.nextSegments,
        collection.pendingSegments,
        collection.queuedSegmentIds
    );

    return {
        ...collection,
        exitStatesBySegmentId: new Map([ ...collection.exitStatesBySegmentId, [ segment.id, exitStates ] ]),
        stateCount: exitStates.length,
        pendingSegments,
        queuedSegmentIds
    };
}

function processPendingSegment(
    context: Readonly<CallbackHandlingContext>,
    collection: Readonly<PendingSegmentCollection>,
    segment: PathSegment,
    analysis: PathAnalysis
): PendingSegmentCollection {
    const entryStates = keepDistinctStates(
        analysis.reduceStates(collectEntryStates(context, segment, collection.exitStatesBySegmentId))
    );
    const visits = entryStates.map(function (entryState) {
        return collectSegmentReportedNodes(context, entryState, segment, analysis.selectReportedNode);
    });
    const reportedNodes = recordReportedNodes(
        collection.reportedNodes,
        collection.reportedNodeSet,
        visits.flatMap(function (visit) {
            return visit.reportedNodes;
        })
    );
    const exitStatesOfVisits = visits.map(function (visit) {
        return visit.exitState;
    });
    const previousExitStates = collection.exitStatesBySegmentId.get(segment.id) ?? [];
    const exitStates = keepDistinctStates(analysis.reduceStates([ ...previousExitStates, ...exitStatesOfVisits ]));

    return areStateListsSame(previousExitStates, exitStates)
        ? { ...collection, reportedNodes }
        : continueWithExitStates({ ...collection, reportedNodes }, segment, exitStates);
}

function createPendingSegmentCollection(
    context: Readonly<CallbackHandlingContext>
): PendingSegmentCollection {
    const queuedSegmentIds = new Set<string>();

    return {
        exitStatesBySegmentId: new Map(),
        stateCount: 0,
        pendingSegments: [ context.codePath.initialSegment ],
        queuedSegmentIds,
        reportedNodeSet: new WeakSet(),
        reportedNodes: []
    };
}

function dropPendingSegment(collection: Readonly<PendingSegmentCollectionWithPendingSegments>): readonly [
    PathSegment,
    PendingSegmentCollection
] {
    const [ segment, ...pendingSegments ] = collection.pendingSegments;

    return [
        segment,
        {
            ...collection,
            pendingSegments,
            queuedSegmentIds: new Set(
                Array.from(collection.queuedSegmentIds).filter(function (segmentId) {
                    return segmentId !== segment.id;
                })
            )
        }
    ];
}

function hasPendingSegment(
    collection: Readonly<PendingSegmentCollection>
): collection is PendingSegmentCollectionWithPendingSegments {
    return collection.pendingSegments.length > 0;
}

function processPendingSegments(
    context: Readonly<CallbackHandlingContext>,
    analysis: PathAnalysis
): PendingSegmentCollection {
    let collection = createPendingSegmentCollection(context);

    while (hasPendingSegment(collection) && collection.stateCount <= analysis.stateLimit) {
        const [ segment, nextCollection ] = dropPendingSegment(collection);
        collection = processPendingSegment(context, nextCollection, segment, analysis);
    }

    return collection;
}

export function collectCallbackHandlingNodes(
    context: Readonly<CallbackHandlingContext>,
    selectReportedNode: ReportedNodeSelector,
    reduceManyStates: StateReduction
): readonly Rule.Node[] {
    const separatePaths = processPendingSegments(context, {
        reduceStates: keepAllStates,
        selectReportedNode,
        stateLimit: separateStateLimit
    });
    if (!hasPendingSegment(separatePaths)) {
        return separatePaths.reportedNodes;
    }
    return processPendingSegments(context, {
        reduceStates: reduceManyStates,
        selectReportedNode,
        stateLimit: Number.POSITIVE_INFINITY
    })
        .reportedNodes;
}
