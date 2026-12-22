import assert from 'node:assert';
import type { Rule } from 'eslint';
import { suite, test } from 'mocha';
import { RuleTesterWithoutDuplicateDetection } from './rule-tester-without-duplicate-detection.test-support.ts';

type RuleTests = Parameters<RuleTesterWithoutDuplicateDetection['run']>[2];
type TestCallback = () => void;

const reportDebugger: Rule.RuleModule = {
    create(context) {
        return {
            DebuggerStatement(node) {
                context.report({ node, message: 'unexpected debugger' });
            }
        };
    }
};

function collectTestCallbacks(tests: RuleTests): readonly TestCallback[] {
    const callbacks: TestCallback[] = [];
    const { describe: originalDescribe, it: originalIt } = RuleTesterWithoutDuplicateDetection;
    const ruleTester = new RuleTesterWithoutDuplicateDetection();
    RuleTesterWithoutDuplicateDetection.describe = function (_title: string, registerTests: TestCallback) {
        registerTests();
    };
    RuleTesterWithoutDuplicateDetection.it = function (_title: string, runTest: TestCallback) {
        callbacks.push(runTest);
    };
    try {
        ruleTester.run('report-debugger', reportDebugger, tests);
    } finally {
        RuleTesterWithoutDuplicateDetection.describe = originalDescribe;
        RuleTesterWithoutDuplicateDetection.it = originalIt;
    }
    return callbacks;
}

function countPassingRuns(tests: RuleTests): number {
    const callbacks = collectTestCallbacks(tests);
    let passingRuns = 0;
    for (const runTest of [ ...callbacks, ...callbacks ]) {
        runTest();
        passingRuns += 1;
    }
    return passingRuns;
}

suite('RuleTesterWithoutDuplicateDetection', function () {
    test('allows running a valid case given as string repeatedly', function () {
        assert.strictEqual(countPassingRuns({ valid: [ 'foo;' ], invalid: [] }), 2);
    });

    test('allows running a valid case given as object repeatedly', function () {
        assert.strictEqual(countPassingRuns({ valid: [ { code: 'foo;' } ], invalid: [] }), 2);
    });

    test('allows running an invalid case repeatedly', function () {
        const invalidCase = { code: 'debugger;', errors: [ { message: 'unexpected debugger' } ] };

        assert.strictEqual(countPassingRuns({ valid: [], invalid: [ invalidCase ] }), 2);
    });

    test('still fails when a valid case reports a problem', function () {
        assert.throws(function () {
            countPassingRuns({ valid: [ 'debugger;' ], invalid: [] });
        }, /Should have no errors but had 1/u);
    });
});
