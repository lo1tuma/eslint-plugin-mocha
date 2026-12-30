import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { noReturnFromAsyncRule } from './no-return-from-async.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });
const message = 'Unexpected use of `return` in a test with an async function';

ruleTester.run('no-return-from-async', noReturnFromAsyncRule, {
    valid: [
        {
            code: 'it("title", async function () { if (ready) { return; } await load(); });',
            name: 'allows leaving a branch without a value'
        },
        {
            code: 'it("title", async function () { if (!ready) { return this.skip(); } await load(); });',
            name: 'allows returning from a branch that skips the test'
        }
    ],
    invalid: [
        {
            code: 'it("title", async function () { if (ready) { return load(); } });',
            errors: [ { message, line: 1, column: 46, endLine: 1, endColumn: 60, suggestions: [] } ],
            name: 'reports a value returned from a branch'
        },
        {
            code:
                'it("title", async function () { switch (kind) { case 1: return load(); default: return store(); } });',
            errors: [
                { message, line: 1, column: 57, endLine: 1, endColumn: 71, suggestions: [] },
                { message, line: 1, column: 81, endLine: 1, endColumn: 96, suggestions: [] }
            ],
            name: 'reports every returned value of a switch statement'
        }
    ]
});
