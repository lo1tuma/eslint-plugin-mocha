import type { Rule } from 'eslint';

export function enqueueNextSegments(
    nextSegments: readonly Readonly<Rule.CodePathSegment>[],
    pendingSegments: readonly Rule.CodePathSegment[],
    queuedSegmentIds: ReadonlySet<string>
): readonly [readonly Rule.CodePathSegment[], ReadonlySet<string>] {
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
