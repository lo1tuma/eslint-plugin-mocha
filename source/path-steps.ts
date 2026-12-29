import { getLastOrThrow } from './list.ts';
import type { ThrowPoint } from './segment-trace.ts';

export type PathSegment = {
    readonly id: string;
    readonly nextSegments: readonly PathSegment[];
    readonly prevSegments: readonly PathSegment[];
};
type Step<Operation> = PathSegment & {
    readonly end: number;
    readonly operations: readonly Operation[];
    readonly addNext: (next: PathSegment) => void;
    readonly addPrevious: (previous: PathSegment) => void;
};
export type Steps<Operation> = {
    readonly all: readonly Step<Operation>[];
    readonly first: Step<Operation>;
    readonly last: Step<Operation>;
};

function createStep<Operation>(id: string, end: number, operations: readonly Operation[]): Step<Operation> {
    const nextSegments: PathSegment[] = [];
    const prevSegments: PathSegment[] = [];
    return {
        id,
        end,
        operations,
        nextSegments,
        prevSegments,
        addNext(next) {
            nextSegments.push(next);
        },
        addPrevious(previous) {
            prevSegments.push(previous);
        }
    };
}

export function linkSteps<Operation>(from: Step<Operation>, to: Step<Operation>): void {
    if (!from.nextSegments.includes(to)) {
        from.addNext(to);
        to.addPrevious(from);
    }
}

export function splitAtThrowPoints<Operation>(
    id: string,
    operations: readonly Operation[],
    throwPoints: readonly ThrowPoint[]
): Steps<Operation> {
    const ends = Array.from(
        new Set([
            0,
            ...throwPoints.map(function ({ precedingOperations }) {
                return precedingOperations;
            }),
            operations.length
        ])
    );
    const all = ends.map(function (end, index) {
        return createStep(`${id}:${end}`, end, operations.slice(ends[index - 1] ?? 0, end));
    });
    all.slice(1).forEach(function (step, index) {
        linkSteps(getLastOrThrow(all.slice(0, index + 1)), step);
    });
    return { all, first: getLastOrThrow(all.slice(0, 1)), last: getLastOrThrow(all) };
}
