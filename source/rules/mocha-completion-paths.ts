import type { Rule, SourceCode } from 'eslint';
import { type AnyFunction, isFunction } from '../ast/node-types.ts';
import { splitReturnValues } from '../ast/return-values.ts';
import type { TraversableNode } from '../ast/visit-child-nodes.ts';

type Segment = Rule.CodePathSegment;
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
type IsPromiseValue = (expression: Readonly<TraversableNode>) => boolean;
type ReportSynchronousExpressions = (callback: Readonly<AnyFunction>, expressions: readonly TraversableNode[]) => void;
type CompletionTracking = {
    readonly sourceCode: Readonly<SourceCode>;
    readonly callbacks: Readonly<WeakSet<Rule.Node>>;
    readonly isPromiseValue: IsPromiseValue;
    readonly report: ReportSynchronousExpressions;
};
type SynchronousPaths = {
    readonly direct: ReadonlySet<Segment>;
    readonly overridden: ReadonlySet<Segment>;
};

function collectSegments(
    start: readonly Segment[],
    getAdjacent: (segment: Readonly<Segment>) => readonly Segment[]
): ReadonlySet<Segment> {
    const seen = new Set<Segment>();
    let pending: ReadonlySet<Segment> = new Set(start);
    while (pending.size > 0) {
        for (const segment of pending) {
            seen.add(segment);
        }
        const adjacent = Array.from(pending).flatMap(getAdjacent);
        pending = new Set(adjacent.filter(function (segment) {
            return !seen.has(segment);
        }));
    }
    return seen;
}

function findSynchronousSegments(
    codePath: Readonly<Rule.CodePath>,
    promiseReturns: ReadonlyMap<Readonly<Segment>, boolean>
): SynchronousPaths {
    const returningSegments = Array.from(promiseReturns.keys());
    const synchronousEntries = collectSegments([ codePath.initialSegment, ...returningSegments ], function (segment) {
        return promiseReturns.get(segment) === true ? [] : segment.nextSegments;
    });
    function canCompleteSynchronously(segment: Readonly<Segment>): boolean {
        return synchronousEntries.has(segment) && promiseReturns.get(segment) !== true;
    }
    const direct = collectSegments(codePath.returnedSegments.filter(canCompleteSynchronously), function (segment) {
        return segment.prevSegments.filter(canCompleteSynchronously);
    });
    const superseded = returningSegments
        .filter(function (segment) {
            return direct.has(segment);
        })
        .flatMap(function (segment) {
            return segment.prevSegments;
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
    return candidates
        .filter(function isOnSynchronousPath(candidate) {
            return candidate.segments.some(function (segment) {
                return paths.overridden.has(segment) || !candidate.isReturnedPromise && paths.direct.has(segment);
            });
        })
        .map(function (candidate) {
            return candidate.expression;
        });
}

function createCallbackPath(isPromiseValue: IsPromiseValue): CallbackPath {
    const active = new Set<Segment>();
    const promiseReturns = new Map<Segment, boolean>();
    const candidates: Candidate[] = [];

    function recordCandidate(expression: Readonly<TraversableNode>, isReturnedPromise: boolean): void {
        candidates.push({ expression, segments: Array.from(active), isReturnedPromise });
    }

    function recordCompletion(waitsForPromise: boolean): void {
        for (const segment of active) {
            promiseReturns.set(segment, waitsForPromise);
        }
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
            if (expression === null) {
                recordCompletion(false);
                return;
            }
            const { returned, discarded } = splitReturnValues(expression);
            const promises = new Set(returned.filter(isPromiseValue));
            recordCompletion(promises.size === returned.length);
            for (const candidate of [ ...discarded, ...returned ]) {
                recordCandidate(candidate, promises.has(candidate));
            }
        },
        findSynchronousExpressions(codePath) {
            return selectSynchronousExpressions(candidates, findSynchronousSegments(codePath, promiseReturns));
        }
    };
}

function declaresOnlyUnusedVariables(sourceCode: Readonly<SourceCode>, node: Readonly<Rule.Node>): boolean {
    return sourceCode.getDeclaredVariables(node).every(function ({ references }) {
        return references.every(function (reference) {
            return !reference.isRead();
        });
    });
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
    return synchronousReturns.length === 0 ? synchronousReturns : [ ...discarded, ...synchronousReturns ];
}

export function trackMochaCompletionPaths(
    completionTracking: Readonly<CompletionTracking>
): Rule.RuleListener {
    const { sourceCode, callbacks, isPromiseValue, report } = completionTracking;
    const callbackPaths = new Map<Rule.CodePath | null, CallbackPath>();
    let currentCodePath: Rule.CodePath | null = null;

    return {
        onCodePathStart(codePath, node) {
            currentCodePath = codePath;
            if (callbacks.has(node)) {
                callbackPaths.set(codePath, createCallbackPath(isPromiseValue));
            }
        },
        onCodePathSegmentStart(segment) {
            callbackPaths.get(currentCodePath)?.enterSegment(segment);
        },
        onCodePathSegmentEnd(segment) {
            callbackPaths.get(currentCodePath)?.leaveSegment(segment);
        },
        'ExpressionStatement:exit'(node) {
            callbackPaths.get(currentCodePath)?.recordStatement(node.expression);
        },
        'VariableDeclarator:exit'(node) {
            const value = node.init ?? null;
            if (value !== null && declaresOnlyUnusedVariables(sourceCode, node)) {
                callbackPaths.get(currentCodePath)?.recordStatement(value);
            }
        },
        'ReturnStatement:exit'(node) {
            callbackPaths.get(currentCodePath)?.recordReturn(node.argument ?? null);
        },
        onCodePathEnd(codePath, node) {
            const path = callbackPaths.get(codePath);
            currentCodePath = codePath.upper;
            if (path !== undefined && isFunction(node)) {
                report(node, getCallbackExpressions(node, path, codePath, isPromiseValue));
            }
        }
    };
}
