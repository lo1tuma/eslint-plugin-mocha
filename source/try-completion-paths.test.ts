import assert from 'node:assert';
import { Linter, type Rule } from 'eslint';
import { suite, test } from 'mocha';
import { getLastOrThrow } from './list.ts';
import type { PathSegment } from './path-steps.ts';
import { type CompletionPath, createTryCompletionRecorder } from './try-completion-paths.ts';

type SegmentLinks = {
    readonly id: string;
    readonly next: readonly string[];
    readonly previous: readonly string[];
};
type AnalyzedPath = {
    readonly original: Readonly<Rule.CodePath>;
    readonly separated: CompletionPath;
};

function getId(segment: PathSegment): string {
    return segment.id;
}

function collectSegmentLinks(path: CompletionPath): readonly SegmentLinks[] {
    const segments = new Set([ path.initialSegment ]);
    for (const segment of segments) {
        segment.nextSegments.forEach(function (next) {
            segments.add(next);
        });
    }
    return Array.from(segments, function ({ id, nextSegments, prevSegments }) {
        return { id, next: nextSegments.map(getId), previous: prevSegments.map(getId) };
    });
}

function analyzeFunction(body: string): AnalyzedPath {
    const paths: AnalyzedPath[] = [];
    const rule: Rule.RuleModule = {
        create() {
            const recorder = createTryCompletionRecorder();
            return {
                onCodePathSegmentStart(segment, node) {
                    if (node.type !== 'Program') {
                        recorder.recordStart(segment, node);
                    }
                },
                onCodePathSegmentEnd: recorder.recordEnd,
                onCodePathEnd(original, node) {
                    if (node.type !== 'Program') {
                        const separated = recorder.separateCompletions(original, new Map()).codePath;
                        paths.push({ original, separated });
                    }
                }
            };
        }
    };
    const linter = new Linter();
    const messages = linter.verify(`function run() { ${body} }`, {
        plugins: { test: { rules: { paths: rule } } },
        rules: { 'test/paths': 'error' }
    });
    assert.deepStrictEqual(messages, []);
    return getLastOrThrow(paths);
}

suite('try completion paths', function () {
    test('separateCompletions() keeps the path of a function without exception handlers', function () {
        const { original, separated } = analyzeFunction('work();');

        assert.strictEqual(separated, original);
    });

    test('separateCompletions() enters a finally block with the completion of its try block', function () {
        const { separated } = analyzeFunction('try { throw reason; } finally { cleanup(); }');

        assert.deepStrictEqual(collectSegmentLinks(separated), [
            { id: 's2_1:0', next: [ 's2_2:0', 's2_5:throw:0' ], previous: [] },
            { id: 's2_2:0', next: [ 's2_5:throw:0' ], previous: [ 's2_1:0' ] },
            { id: 's2_5:throw:0', next: [], previous: [ 's2_1:0', 's2_2:0' ] }
        ]);
    });

    test('separateCompletions() starts a nested finally block with a normal outer completion', function () {
        const { separated } = analyzeFunction('try { } finally { try { throw reason; } finally { cleanup(); } }');

        assert.deepStrictEqual(collectSegmentLinks(separated), [
            { id: 's2_1:0', next: [ 's2_2:normal:0', 's2_5:normal:throw:0' ], previous: [] },
            { id: 's2_2:normal:0', next: [ 's2_5:normal:throw:0' ], previous: [ 's2_1:0' ] },
            { id: 's2_5:normal:throw:0', next: [], previous: [ 's2_1:0', 's2_2:normal:0' ] }
        ]);
    });
});
