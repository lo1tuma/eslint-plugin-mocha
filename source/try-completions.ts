import type { Rule } from 'eslint';
import { expectNodeRange } from './ast/node-location.ts';
import { getParentNode } from './ast/node-types.ts';
import { isWithinRange } from './ast/scoped-references.ts';
import {
    countEnclosingFinalizers,
    isExceptionHandler,
    isFinalizer,
    isTryStatement
} from './ast/try-statement.ts';
import { getLastOrThrow } from './list.ts';
import { expectBoundaryNode, type Segment, type SegmentTrace } from './segment-trace.ts';

type Completion = 'normal' | 'return' | 'throw';

export type CompletionsByFinalizer = readonly Completion[];
export type SegmentVisit = {
    readonly segment: Segment;
    readonly completions: CompletionsByFinalizer;
};
export type HandlerEntries = ReadonlyMap<Rule.Node | null, readonly Segment[]>;

function endsBeforeHandler(trace: SegmentTrace, segment: Segment, handler: Rule.Node): boolean {
    const end = expectBoundaryNode(trace.endNodes, segment);
    return isExceptionHandler(end) && getParentNode(end) === getParentNode(handler);
}

function continuesNormally(trace: SegmentTrace, segment: Segment, finalizer: Rule.Node): boolean {
    const previous = getLastOrThrow(segment.prevSegments);
    const normalEntry = previous.nextSegments.find(function (next) {
        return trace.startNodes.get(next) === finalizer;
    });
    return normalEntry === segment && endsBeforeHandler(trace, previous, finalizer);
}

function isEnteredByException(trace: SegmentTrace, segment: Segment, handler: Rule.Node): boolean {
    return !isFinalizer(handler) || !continuesNormally(trace, segment, handler);
}

export function findHandlerEntries(trace: SegmentTrace): HandlerEntries {
    const entries = new Map<Rule.Node, readonly Segment[]>();
    for (const [ segment, node ] of trace.startNodes) {
        if (isExceptionHandler(node) && isEnteredByException(trace, segment, node)) {
            entries.set(node, [ ...entries.get(node) ?? [], segment ]);
        }
    }
    return entries;
}

function getCompletionAtEnd(trace: SegmentTrace, visit: SegmentVisit): Completion | undefined {
    if (trace.returningSegments.has(visit.segment)) {
        return 'return';
    }
    const end = expectBoundaryNode(trace.endNodes, visit.segment);
    return isTryStatement(end) ? visit.completions[countEnclosingFinalizers(end)] : undefined;
}

export function completesFunction(trace: SegmentTrace, visit: SegmentVisit): boolean {
    return getCompletionAtEnd(trace, visit) !== 'throw';
}

function keepOuterCompletions(completions: CompletionsByFinalizer, depth: number): CompletionsByFinalizer {
    return Array.from({ length: depth }, function (_unused, index) {
        return completions[index] ?? 'normal';
    });
}

export function enterHandler(
    completions: CompletionsByFinalizer,
    handler: Rule.Node,
    completion: Completion
): CompletionsByFinalizer {
    const depth = countEnclosingFinalizers(handler);
    return isFinalizer(handler)
        ? [ ...keepOuterCompletions(completions, depth - 1), completion ]
        : keepOuterCompletions(completions, depth);
}

function skipsCatchClause(trace: SegmentTrace, visit: SegmentVisit, start: Rule.Node): boolean {
    const end = expectBoundaryNode(trace.endNodes, visit.segment);
    return end.type === 'CatchClause' && isWithinRange(start, expectNodeRange(end));
}

function enterHandlerFromSegment(
    trace: SegmentTrace,
    visit: SegmentVisit,
    handler: Rule.Node
): CompletionsByFinalizer | null {
    const completion = getCompletionAtEnd(trace, visit) ?? 'throw';
    if (completion === 'return' && !isFinalizer(handler)) {
        return null;
    }
    return endsBeforeHandler(trace, visit.segment, handler)
        ? null
        : enterHandler(visit.completions, handler, completion);
}

export function enterNextSegment(
    trace: SegmentTrace,
    visit: SegmentVisit,
    next: Segment,
    entries: HandlerEntries
): CompletionsByFinalizer | null {
    const start = expectBoundaryNode(trace.startNodes, next);
    if (skipsCatchClause(trace, visit, start)) {
        return null;
    }
    return entries.get(start)?.includes(next) === true
        ? enterHandlerFromSegment(trace, visit, start)
        : keepOuterCompletions(visit.completions, countEnclosingFinalizers(start));
}
