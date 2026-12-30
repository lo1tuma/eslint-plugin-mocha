import type { Rule } from 'eslint';
import type { Except } from 'type-fest';
import { findExceptionHandler } from './ast/try-statement.ts';
import { getLastOrThrow } from './list.ts';
import { linkSteps, type PathSegment, splitAtThrowPoints, type Steps } from './path-steps.ts';
import {
    createSegmentTraceRecorder,
    expectBoundaryNode,
    type Segment,
    type SegmentTrace,
    type SegmentTraceRecorder,
    type ThrowPoint
} from './segment-trace.ts';
import {
    completesFunction,
    type CompletionsByFinalizer,
    enterHandler,
    enterNextSegment,
    findHandlerEntries,
    type HandlerEntries,
    type SegmentVisit
} from './try-completions.ts';

type OperationsBySegmentId<Operation> = ReadonlyMap<string, readonly Operation[]>;

export type CompletionPath = {
    readonly initialSegment: PathSegment;
    readonly returnedSegments: readonly PathSegment[];
};
type SeparatedPath<Operation> = {
    readonly codePath: CompletionPath;
    readonly operationsBySegmentId: OperationsBySegmentId<Operation>;
};
type SeparateCompletions = <Operation>(
    codePath: Readonly<Rule.CodePath>,
    operationsBySegmentId: OperationsBySegmentId<Operation>
) => SeparatedPath<Operation>;
export type TryCompletionRecorder = Except<SegmentTraceRecorder, 'trace'> & {
    readonly separateCompletions: SeparateCompletions;
};
type VisitedSteps<Operation> = SegmentVisit & { readonly steps: Steps<Operation>; };
type Transition<Operation> = SegmentVisit & { readonly from: Steps<Operation>['last']; };

function findRegularTransitions<Operation>(
    trace: SegmentTrace,
    entries: HandlerEntries,
    visit: VisitedSteps<Operation>
): readonly Transition<Operation>[] {
    return visit.segment.nextSegments.flatMap(function (segment) {
        const completions = enterNextSegment(trace, visit, segment, entries);
        return completions === null ? [] : { from: visit.steps.last, segment, completions };
    });
}

function findHandlerEntry(entries: HandlerEntries, throwPoint: ThrowPoint): Segment | undefined {
    const parallelEntries = entries.get(findExceptionHandler(throwPoint.node)) ?? [];
    return parallelEntries[throwPoint.parallelPath % parallelEntries.length];
}

function findExceptionTransitions<Operation>(
    trace: SegmentTrace,
    entries: HandlerEntries,
    visit: VisitedSteps<Operation>
): readonly Transition<Operation>[] {
    const throwPoints = trace.throwPoints.get(visit.segment) ?? [];
    return throwPoints.flatMap(function (throwPoint) {
        const segment = findHandlerEntry(entries, throwPoint);
        if (segment === undefined) {
            return [];
        }
        const handler = expectBoundaryNode(trace.startNodes, segment);
        const completions = enterHandler(visit.completions, handler, 'throw');
        return visit
            .steps
            .all
            .filter(function endsAtThrowPoint({ end }) {
                return end === throwPoint.precedingOperations;
            })
            .map(function (from) {
                return { from, segment, completions };
            });
    });
}

function visitCompletionPaths<Operation>(
    trace: SegmentTrace,
    entries: HandlerEntries,
    codePath: Readonly<Rule.CodePath>,
    operationsBySegmentId: OperationsBySegmentId<Operation>
): readonly VisitedSteps<Operation>[] {
    const visits = new Map<string, VisitedSteps<Operation>>();

    function visitSegment(segment: Segment, completions: CompletionsByFinalizer): VisitedSteps<Operation> {
        const id = [ segment.id, ...completions ].join(':');
        const operations = operationsBySegmentId.get(segment.id) ?? [];
        const visit = visits.get(id) ?? {
            segment,
            completions,
            steps: splitAtThrowPoints(id, operations, trace.throwPoints.get(segment) ?? [])
        };
        visits.set(id, visit);
        return visit;
    }

    visitSegment(codePath.initialSegment, []);
    for (const visit of visits.values()) {
        const transitions = [
            ...findRegularTransitions(trace, entries, visit),
            ...findExceptionTransitions(trace, entries, visit)
        ];
        for (const { from, segment, completions } of transitions) {
            linkSteps(from, visitSegment(segment, completions).steps.first);
        }
    }
    return Array.from(visits.values());
}

function separateCompletions<Operation>(
    trace: SegmentTrace,
    codePath: Readonly<Rule.CodePath>,
    operationsBySegmentId: OperationsBySegmentId<Operation>
): SeparatedPath<Operation> {
    const entries = findHandlerEntries(trace);
    if (entries.size === 0) {
        return { codePath, operationsBySegmentId };
    }

    const visits = visitCompletionPaths(trace, entries, codePath, operationsBySegmentId);
    const steps = visits.flatMap(function (visit) {
        return visit.steps.all;
    });
    const returnedVisits = visits.filter(function (visit) {
        return codePath.returnedSegments.includes(visit.segment) && completesFunction(trace, visit);
    });
    return {
        codePath: {
            initialSegment: getLastOrThrow(steps.slice(0, 1)),
            returnedSegments: returnedVisits.map(function (visit) {
                return visit.steps.last;
            })
        },
        operationsBySegmentId: new Map(steps.map(function ({ id, operations }) {
            return [ id, operations ];
        }))
    };
}

export function createTryCompletionRecorder(): TryCompletionRecorder {
    const { trace, ...recorder } = createSegmentTraceRecorder();
    return {
        ...recorder,
        separateCompletions(codePath, operationsBySegmentId) {
            return separateCompletions(trace, codePath, operationsBySegmentId);
        }
    };
}
