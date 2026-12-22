import assert from 'node:assert';
import { type Rule, RuleTester } from 'eslint';
import { suite, test } from 'mocha';
import { type RuleTests, withoutDuplicateDetection } from './rule-tester-duplicate-detection.test-support.ts';

const reportDebugger: Rule.RuleModule = {
    create(context) {
        return {
            DebuggerStatement(node) {
                context.report({ node, message: 'unexpected debugger' });
            }
        };
    }
};

type TestCallback = () => void;

function collectTestCallbacks(tests: RuleTests): readonly TestCallback[] {
    const callbacks: TestCallback[] = [];
    const { describe: originalDescribe, it: originalIt } = RuleTester;
    const ruleTester = new RuleTester();
    RuleTester.describe = function (_title: string, registerTests: TestCallback) {
        registerTests();
    };
    RuleTester.it = function (_title: string, runTest: TestCallback) {
        callbacks.push(runTest);
    };
    try {
        ruleTester.run('report-debugger', reportDebugger, tests);
    } finally {
        RuleTester.describe = originalDescribe;
        RuleTester.it = originalIt;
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

suite('withoutDuplicateDetection()', function () {
    test('allows running a valid case given as string repeatedly', function () {
        const tests = withoutDuplicateDetection({ valid: [ 'foo;' ], invalid: [] });

        assert.strictEqual(countPassingRuns(tests), 2);
    });

    test('allows running a valid case given as object repeatedly', function () {
        const tests = withoutDuplicateDetection({ valid: [ { code: 'foo;' } ], invalid: [] });

        assert.strictEqual(countPassingRuns(tests), 2);
    });

    test('allows running an invalid case repeatedly', function () {
        const tests = withoutDuplicateDetection({
            valid: [],
            invalid: [ { code: 'debugger;', errors: [ { message: 'unexpected debugger' } ] } ]
        });

        assert.strictEqual(countPassingRuns(tests), 2);
    });

    test('still fails when a valid case reports a problem', function () {
        const tests = withoutDuplicateDetection({ valid: [ 'debugger;' ], invalid: [] });

        assert.throws(function () {
            countPassingRuns(tests);
        }, /Should have no errors but had 1/u);
    });
});
