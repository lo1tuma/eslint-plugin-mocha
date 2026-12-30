import type { PathSegment } from './path-steps.ts';

export function enqueueNextSegments(
    nextSegments: readonly PathSegment[],
    pendingSegments: readonly PathSegment[],
    queuedSegmentIds: ReadonlySet<string>
): readonly [readonly PathSegment[], ReadonlySet<string>] {
    let nextPendingSegments = pendingSegments;
    let nextQueuedSegmentIds = queuedSegmentIds;

    nextSegments.forEach(function enqueueNextSegment(nextSegment) {
        if (!nextQueuedSegmentIds.has(nextSegment.id)) {
            nextPendingSegments = [ ...nextPendingSegments, nextSegment ];
            nextQueuedSegmentIds = new Set([ ...nextQueuedSegmentIds, nextSegment.id ]);
        }
    });

    return [ nextPendingSegments, nextQueuedSegmentIds ];
}
