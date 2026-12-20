import type { Rule } from 'eslint';
import { type AnyFunction, isFunction } from '../ast/node-types.ts';
import { splitReturnValues } from '../ast/return-values.ts';
import type { TraversableNode } from '../ast/visit-child-nodes.ts';

type Segment = Rule.CodePathSegment;
type Completion = 'promise' | 'synchronous';
type Candidate = {
    readonly expression: TraversableNode;
    readonly segments: readonly Segment[];
    readonly isReturnedPromise: boolean;
};
type CallbackPath = {
    readonly enterSegment: (segment: Readonly<Segment>) => void;
    readonly leaveSegment: (segment: Readonly<Segment>) => void;
    readonly recordStatement: (expression: Readonly<TraversableNode>) => void;
    readonly recordReturn: (expression: Readonly<TraversableNode> | null) => void;
    readonly findSynchronousExpressions: (codePath: Readonly<Rule.CodePath>) => readonly TraversableNode[];
};
type PathFrame = {
    readonly callback: CallbackPath | undefined;
    readonly upper: PathFrame | null;
};
type IsPromiseValue = (expression: Readonly<TraversableNode>) => boolean;
type ReportSynchronousExpressions = (callback: Readonly<AnyFunction>, expressions: readonly TraversableNode[]) => void;
type SynchronousPaths = {
    readonly direct: ReadonlySet<Segment>;
    readonly overridden: ReadonlySet<Segment>;
};

function collectSegments(
    start: readonly Segment[],
    getAdjacent: (segment: Readonly<Segment>) => readonly Segment[]
): ReadonlySet<Segment> {
    const pending = start.filter(function (segment) {
        return segment.reachable;
    });
    const seen = new Set(pending);
    let next = pending.pop();
    while (next !== undefined) {
        const adjacent = getAdjacent(next).filter(function (segment) {
            return segment.reachable && !seen.has(segment);
        });
        for (const segment of adjacent) {
            seen.add(segment);
            pending.push(segment);
        }
        next = pending.pop();
    }
    return seen;
}

function findSynchronousSegments(
    codePath: Readonly<Rule.CodePath>,
    returns: ReadonlyMap<Readonly<Segment>, Completion>
): SynchronousPaths {
    const synchronousReturns = Array.from(returns).flatMap(function ([ segment, completion ]) {
        return completion === 'synchronous' ? [ segment ] : [];
    });
    const synchronousEntries = collectSegments([ codePath.initialSegment, ...synchronousReturns ], function (segment) {
        return returns.get(segment) === 'promise' ? [] : segment.nextSegments;
    });
    function canCompleteSynchronously(segment: Readonly<Segment>): boolean {
        return synchronousEntries.has(segment) && returns.get(segment) !== 'promise';
    }
    const direct = collectSegments(codePath.returnedSegments.filter(canCompleteSynchronously), function (segment) {
        return segment.prevSegments.filter(canCompleteSynchronously);
    });
    const superseded = synchronousReturns.flatMap(function (segment) {
        return direct.has(segment) ? segment.prevSegments : [];
    });
    const overridden = collectSegments(superseded, function (segment) {
        return segment.prevSegments;
    });
    return { direct, overridden };
}

function selectSynchronousExpressions(
    candidates: readonly Candidate[],
    paths: Readonly<SynchronousPaths>
): readonly TraversableNode[] {
    return candidates.flatMap(function (candidate) {
        const isOnSynchronousPath = candidate.segments.some(function (segment) {
            return paths.overridden.has(segment) || !candidate.isReturnedPromise && paths.direct.has(segment);
        });
        return isOnSynchronousPath ? [ candidate.expression ] : [];
    });
}

function createCallbackPath(isPromiseValue: IsPromiseValue): CallbackPath {
    const active = new Set<Segment>();
    const returns = new Map<Segment, Completion>();
    const candidates: Candidate[] = [];

    function recordCandidate(expression: Readonly<TraversableNode>, isReturnedPromise: boolean): void {
        candidates.push({ expression, segments: Array.from(active), isReturnedPromise });
    }

    return {
        enterSegment(segment) {
            active.add(segment);
        },
        leaveSegment(segment) {
            active.delete(segment);
        },
        recordStatement(expression) {
            recordCandidate(expression, false);
        },
        recordReturn(expression) {
            const values = expression === null ? { returned: [], discarded: [] } : splitReturnValues(expression);
            const promises = new Set(values.returned.filter(isPromiseValue));
            const completion = promises.size > 0 && promises.size === values.returned.length
                ? 'promise'
                : 'synchronous';
            for (const segment of active) {
                returns.set(segment, completion);
            }
            for (const candidate of [ ...values.discarded, ...values.returned ]) {
                recordCandidate(candidate, promises.has(candidate));
            }
        },
        findSynchronousExpressions(codePath) {
            return selectSynchronousExpressions(candidates, findSynchronousSegments(codePath, returns));
        }
    };
}

function getCallbackExpressions(
    callback: Readonly<AnyFunction>,
    path: Readonly<CallbackPath>,
    codePath: Readonly<Rule.CodePath>,
    isPromiseValue: IsPromiseValue
): readonly TraversableNode[] {
    if (callback.body.type === 'BlockStatement') {
        return path.findSynchronousExpressions(codePath);
    }
    const { returned, discarded } = splitReturnValues(callback.body);
    const synchronousReturns = returned.filter(function (expression) {
        return !isPromiseValue(expression);
    });
    return [ ...discarded, ...synchronousReturns ];
}

export function trackMochaCompletionPaths(
    callbacks: Readonly<WeakSet<Rule.Node>>,
    isPromiseValue: IsPromiseValue,
    report: ReportSynchronousExpressions
): Rule.RuleListener {
    let frame: PathFrame | null = null;

    return {
        onCodePathStart(_codePath, node) {
            const callback = callbacks.has(node) ? createCallbackPath(isPromiseValue) : undefined;
            frame = { callback, upper: frame };
        },
        onCodePathSegmentStart(segment) {
            frame?.callback?.enterSegment(segment);
        },
        onCodePathSegmentEnd(segment) {
            frame?.callback?.leaveSegment(segment);
        },
        'ExpressionStatement:exit'(node) {
            frame?.callback?.recordStatement(node.expression);
        },
        'ReturnStatement:exit'(node) {
            frame?.callback?.recordReturn(node.argument ?? null);
        },
        onCodePathEnd(codePath, node) {
            const path = frame?.callback;
            frame = frame?.upper ?? null;
            if (path !== undefined && isFunction(node)) {
                report(node, getCallbackExpressions(node, path, codePath, isPromiseValue));
            }
        }
    };
}
