import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { noAsyncInSyncTestsRule } from './no-async-in-sync-tests.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });
const messageId = 'unexpectedPromiseAsyncOperation';

ruleTester.run('no-async-in-sync-tests', noAsyncInSyncTestsRule, {
    valid: [
        {
            code: 'it("", () => { const task = load().then(check); return task; });',
            name: 'allows returning a stored promise'
        },
        {
            code: 'it("", () => { const task = load().then(check); verify(task); });',
            name: 'allows passing on a stored promise'
        },
        {
            code: 'it("", () => { const { first, second } = load().then(check); verify(second); });',
            name: 'allows using one of several destructured values'
        },
        {
            code: 'it("", () => { const task = load().then(check); return other().then(check); });',
            name: 'allows an unused promise when another promise is returned'
        },
        {
            code: 'it("", () => { let task; const count = 1; });',
            name: 'allows unused variables without async work'
        },
        {
            code: 'it("", () => { const timer = setTimeout(check, 1); clearTimeout(timer); });',
            name: 'allows using a stored timer'
        },
        {
            code: 'const task = load().then(check); it("", () => {});',
            name: 'allows an unused promise outside of a test'
        }
    ],
    invalid: [
        {
            code: 'it("", () => { const task = load().then(check); });',
            errors: [ { messageId, line: 1, column: 29, endLine: 1, endColumn: 47, suggestions: [] } ],
            name: 'reports a promise in an unused variable'
        },
        {
            code: 'it("", () => { let task = load().then(check); task = null; return 1; });',
            errors: [ { messageId, line: 1, column: 27, endLine: 1, endColumn: 45, suggestions: [] } ],
            name: 'reports a promise in a variable that is only overwritten'
        },
        {
            code: 'it("", () => { const { state } = load().then(check); });',
            errors: [ { messageId, line: 1, column: 34, endLine: 1, endColumn: 52, suggestions: [] } ],
            name: 'reports a promise when its destructured value is unused'
        },
        {
            code: 'it("", () => { const timer = setTimeout(check, 1); });',
            errors: [ {
                messageId: 'unexpectedScheduledAsyncOperation',
                line: 1,
                column: 30,
                endLine: 1,
                endColumn: 50,
                suggestions: []
            } ],
            name: 'reports scheduled work in an unused variable'
        }
    ]
});
