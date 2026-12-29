import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { handleDoneCallbackRule } from './handle-done-callback.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });
const message = 'Expected "done" callback to be handled.';

ruleTester.run('handle-done-callback', handleDoneCallbackRule, {
    valid: [
        {
            code: 'function load() { return 1; } it("title", function (done) { done(); });',
            name: 'ignores a return in a function without a callback'
        },
        {
            code: 'it("title", function (done) { try { try { return; } finally { throw reason; } } ' +
                'catch { } finally { cleanup(); } done(); });',
            name: 'allows completing after an exception that replaces a return'
        },
        {
            code: 'it("title", function (done) { try { return done(); } finally { cleanup(); } });',
            name: 'allows returning a completion from a try block with a finally block'
        },
        {
            code: 'it("title", function (done) { try { if (ready) { return done(); } } finally { cleanup(); } ' +
                'done(); });',
            name: 'allows completing after a finally block when one branch returns'
        },
        {
            code: 'it("title", function (done) { try { check(); } catch (error) { return done(error); } finally { ' +
                'if (open) { close(); } } done(); });',
            name: 'allows returning a completion from a catch block with a finally block'
        },
        {
            code: 'it("title", function (done) { try { try { return done(); } finally { first(); } } finally { ' +
                'second(); } });',
            name: 'allows returning a completion through nested finally blocks'
        },
        {
            code: 'it("title", function (done) { try { check(); return; } finally { done(); } });',
            name: 'allows completing in a finally block'
        },
        {
            code: 'it("title", function (done) { try { done(); } finally { try { cleanup(); } catch { log(); } } ' +
                'work(); });',
            name: 'allows recovering inside a finally block that also runs for exceptions'
        }
    ],

    invalid: [
        {
            code: 'it("title", function (done) { try { try { throw reason; } finally { return; } } finally { } });',
            errors: [ { message, line: 1, column: 23, endLine: 1, endColumn: 27 } ],
            name: 'reports a return in a finally block that leaves another try statement'
        },
        {
            code: 'it("title", function (done) { try { check(); } finally { cleanup(); } });',
            errors: [ { message, line: 1, column: 23, endLine: 1, endColumn: 27 } ],
            name: 'reports a test that only cleans up in a finally block'
        },
        {
            code: 'it("title", function (done) { try { check(); done(); } catch (error) { log(error); } });',
            errors: [ { message, line: 1, column: 23, endLine: 1, endColumn: 27 } ],
            name: 'reports a catch block that does not complete'
        },
        {
            code: 'it("title", function (done) { try { if (ready) { return; } done(); } finally { cleanup(); } });',
            errors: [ { message, line: 1, column: 23, endLine: 1, endColumn: 27 } ],
            name: 'reports a return without completion before a finally block'
        },
        {
            code: 'it("title", function (done) { try { try { check(); return done(); } finally { cleanup(); } } ' +
                'catch (error) { log(error); } });',
            errors: [ { message, line: 1, column: 23, endLine: 1, endColumn: 27 } ],
            name: 'reports an outer catch block that does not complete after an inner finally block'
        },
        {
            code: 'it("title", function (done) { try { try { check(); } finally { return done(); } } catch ' +
                '(error) { log(error); } });',
            errors: [ { message, line: 1, column: 23, endLine: 1, endColumn: 27 } ],
            name: 'reports an outer catch block when completing in the inner finally block throws'
        },
        {
            code: 'it("title", function (done) { try { check(); done(); } finally { if (failed) { return; } } });',
            errors: [ { message, line: 1, column: 23, endLine: 1, endColumn: 27 } ],
            name: 'reports a return in a finally block that hides an exception'
        }
    ]
});
