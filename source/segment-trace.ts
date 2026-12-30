import type { Rule } from 'eslint';

export type Segment = Readonly<Rule.CodePathSegment>;
export type ThrowPoint = {
    readonly node: Rule.Node;
    readonly parallelPath: number;
    readonly precedingOperations: number;
};

export type SegmentTrace = {
    readonly startNodes: ReadonlyMap<Segment, Rule.Node>;
    readonly endNodes: ReadonlyMap<Segment, Rule.Node>;
    readonly returningSegments: ReadonlySet<Segment>;
    readonly throwPoints: ReadonlyMap<Segment, readonly ThrowPoint[]>;
};

export type SegmentTraceRecorder = {
    readonly trace: SegmentTrace;
    readonly recordStart: (segment: Segment, node: Rule.Node) => void;
    readonly recordEnd: (segment: Segment, node: Rule.Node) => void;
    readonly recordReturn: (segment: Segment) => void;
    readonly recordThrowPoint: (segment: Segment, throwPoint: ThrowPoint) => void;
};

export function createSegmentTraceRecorder(): SegmentTraceRecorder {
    const startNodes = new Map<Segment, Rule.Node>();
    const endNodes = new Map<Segment, Rule.Node>();
    const returningSegments = new Set<Segment>();
    const throwPoints = new Map<Segment, ThrowPoint[]>();

    return {
        trace: { startNodes, endNodes, returningSegments, throwPoints },
        recordStart(segment, node) {
            startNodes.set(segment, node);
        },
        recordEnd(segment, node) {
            endNodes.set(segment, node);
        },
        recordReturn(segment) {
            returningSegments.add(segment);
        },
        recordThrowPoint(segment, throwPoint) {
            const recorded = throwPoints.get(segment) ?? [];
            recorded.push(throwPoint);
            throwPoints.set(segment, recorded);
        }
    };
}

export function expectBoundaryNode(nodes: ReadonlyMap<Segment, Rule.Node>, segment: Segment): Rule.Node {
    const node = nodes.get(segment);
    if (node === undefined) {
        throw new TypeError(`Expected segment ${segment.id} to be traced.`);
    }
    return node;
}
