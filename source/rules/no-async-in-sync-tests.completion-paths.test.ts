import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { noAsyncInSyncTestsRule } from './no-async-in-sync-tests.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });

ruleTester.run('no-async-in-sync-tests', noAsyncInSyncTestsRule, {
    valid: [
        {
            code: 'it("", () => (first().then(check), second().then(check)));',
            name: 'ignores discarded promises when an arrow function returns a promise'
        },
        {
            code: 'it("", () => { setTimeout(work); return (log(), load().then(check)); });',
            name: 'allows a promise returned as the last sequence value'
        },
        {
            code: 'it("", () => { return flag ? (log(), load().then(check)) : 0; });',
            name: 'allows a promise returned from a sequence in one branch'
        },
        {
            code: 'it("", function () { const start = function () { return load(); }; });',
            name: 'ignores returns of nested functions'
        }
    ],

    invalid: [
        {
            code: 'it("", () => (setTimeout(work), log()));',
            errors: [ {
                messageId: 'unexpectedScheduledAsyncOperation',
                line: 1,
                column: 15,
                endLine: 1,
                endColumn: 31
            } ],
            name: 'reports discarded work when an arrow function returns no promise'
        },
        {
            code: 'it("", () => { while (flag) { setTimeout(work); } });',
            errors: [ {
                messageId: 'unexpectedScheduledAsyncOperation',
                line: 1,
                column: 31,
                endLine: 1,
                endColumn: 47
            } ],
            name: 'reports scheduled work in a loop'
        },
        {
            code: 'it("", () => { setTimeout(work); if (first) { log(); } if (second) { log(); } });',
            errors: [ {
                messageId: 'unexpectedScheduledAsyncOperation',
                line: 1,
                column: 16,
                endLine: 1,
                endColumn: 32
            } ],
            name: 'reports scheduled work before several branches'
        },
        {
            code:
                'it("", () => { try { if (flag) return; } finally { setTimeout(work); } return load().then(check); });',
            errors: [ {
                messageId: 'unexpectedScheduledAsyncOperation',
                line: 1,
                column: 52,
                endLine: 1,
                endColumn: 68
            } ],
            name: 'reports scheduled work in a finally block that completes a bare return'
        },
        {
            code: 'it("", () => { return flag ? setTimeout(work) : 0; });',
            errors: [ {
                messageId: 'unexpectedScheduledAsyncOperation',
                line: 1,
                column: 30,
                endLine: 1,
                endColumn: 46
            } ],
            name: 'reports scheduled work returned from one branch'
        },
        {
            code: 'it("test", () => { try { return load().then(check); } finally { if (flag) { log(); } return; } });',
            errors: [ {
                messageId: 'unexpectedPromiseAsyncOperation',
                line: 1,
                column: 33,
                endLine: 1,
                endColumn: 51
            } ],
            name: 'reports a promise when finally branches before overriding the return'
        }
    ]
});
