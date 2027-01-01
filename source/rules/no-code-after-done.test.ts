import { meta, parseForESLint } from '@typescript-eslint/parser';
import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { noCodeAfterDoneRule } from './no-code-after-done.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });
const message = 'Do not execute code after calling the Mocha callback';
const typescriptLanguageOptions = { parser: { meta, parseForESLint } };

ruleTester.run('no-code-after-done', noCodeAfterDoneRule, {
    valid: [
        {
            code: 'it("title", function (done) { done(); class Stub { static end() {} } });',
            name: 'allows declaring a class without static fields after a completion'
        },
        {
            code: 'it("title", function (done) { done(); done(); done(); });',
            name: 'ignores every repeated call of done'
        },
        {
            code: 'it("title", function (done) { let next = done; if (first) { next = done; } next(); next(); });',
            name: 'ignores a repeated call through a name that refers to done on every path'
        },
        {
            code: 'it("title", function (done) { let next = noop; if (first) { next = done; } next(); next(); });',
            name: 'ignores a repeated call through a name that refers to done on the completed path'
        },
        {
            code: 'it("title", function (done) { let next = noop; if (first) { next = done; done(); } next(); });',
            name: 'ignores a call that only repeats done on the completed path'
        },
        {
            code:
                'it("title", function (done) { try { check(); done(); } catch (error) { log(error); throw error; } });',
            name: 'allows code in a catch block after a completion that ends the try block'
        },
        'it("title", function(done) { done(); });',
        'it("title", function(done) { return done(); });',
        'it("title", function(done) { const foo = done; foo(); });',
        'it("title", function(finish) { finish(); });',
        'it("title", function([finish]) { finish(); });',
        'it("title", function(done) { handler(function () { done(); return; }); });',
        'it("title", function(done) { const foo = done; setTimeout(foo, 0); });',
        'it("title", function(done) { getCallbacks().complete = done; done(); });',
        'it("title", async function() { await work(); });',
        'it("title", function() { work(); });',
        'notMocha("title", function(done) { done(); expect(true).to.be.false; });',

        {
            code: 'it("title", function(done) { let a, b; while (check()) { b = { x: done }; } ' +
                'while (check() && work()) { b = done; } for (a = b; check(); work()) {} });',
            name: 'finishes when a loop follows a copy of the callback or its container'
        },
        {
            code: 'it("title", function(this: Mocha.Context, done) { done(); });',
            languageOptions: typescriptLanguageOptions
        },
        {
            code: 'it("title", function(done) { class Fixture { result = [ done(), work() ]; } });',
            name: 'ignores class field initializers'
        },
        {
            code: 'it("title", function(done) { load(function () { done(); }); work(); });',
            name: 'allows code after registering a completing callback'
        },
        {
            code: 'it("title", function(done) { const finish = done; done = noop; while (check()) { ' +
                'done(); } finish(); });',
            name: 'ignores loop calls to a callback variable that was replaced before the loop'
        }
    ],

    invalid: [
        {
            code:
                'it("title", function (done) { let next = noop; if (first) { next = done; done(); } else { done(); } next(); });',
            errors: [ { message, line: 1, column: 101, endLine: 1, endColumn: 107 } ],
            name: 'reports a call that repeats done on only one of two completed paths'
        },
        {
            code:
                'it("title", function (done) { let next = noop; if (first) { done(); } else { next = done; } next(); });',
            errors: [ { message, line: 1, column: 93, endLine: 1, endColumn: 99 } ],
            name: 'reports a call that completes one path and follows done on another one'
        },
        {
            code: 'it("title", function (done) { let next = noop; if (first) { next = done; } done(); next(); });',
            errors: [ { message, line: 1, column: 84, endLine: 1, endColumn: 90 } ],
            name: 'reports a call after done when the name refers to done on some paths'
        },
        {
            code:
                'it("title", function (done) { const callbacks = {}; if (first) { callbacks.next = done; } done(); callbacks.next(); });',
            errors: [ { message, line: 1, column: 99, endLine: 1, endColumn: 115 } ],
            name: 'reports a call after done when the property refers to done on some paths'
        },
        {
            code: 'it("title", function (done) { try { done(); } catch { return; } finally { cleanup(); } });',
            errors: [ { message, line: 1, column: 75, endLine: 1, endColumn: 84 } ],
            name: 'reports code in a finally block after a catch block that returns'
        },
        {
            code: 'it("title", function(done) { let next = noop; if (failed) { done(error); } else ' +
                '{ next = done; } next(); });',
            errors: [ { message, line: 1, column: 98, endLine: 1, endColumn: 104 } ],
            name: 'reports a call that no longer completes the test after an earlier completion'
        },
        {
            code: 'it("title", function(done) { let callbacks = { complete: done }; callbacks = { ' +
                'complete: callbacks.complete, retries: 1 }; callbacks.complete(); work(); });',
            errors: [ { message, line: 1, column: 146, endLine: 1, endColumn: 152 } ],
            name: 'reports code after a completion through a container that is rebuilt from itself'
        },
        {
            code: 'it("title", function(done) { done(); while (check()) { work(); } });',
            errors: [
                { message, line: 1, column: 45, endLine: 1, endColumn: 52 },
                { message, line: 1, column: 56, endLine: 1, endColumn: 62 }
            ],
            name: 'reports the condition and body of a loop after completion'
        },
        {
            code: 'it("title", function(done) { done(); expect(true).to.be.true; });',
            errors: [ { message, line: 1, column: 38, endLine: 1, endColumn: 50 } ]
        },
        {
            code: 'it("title", function(done) { const foo = done; foo(); expect(true).to.be.true; });',
            errors: [ { message, line: 1, column: 55, endLine: 1, endColumn: 67 } ]
        },
        {
            code: 'it("title", function(done) { const foo = done; setTimeout(foo, 0); expect(true).to.be.true; });',
            errors: [ { message, line: 1, column: 68, endLine: 1, endColumn: 80 } ]
        },
        {
            code: 'it("title", function(done) { let finish; finish = done; finish(); expect(true).to.be.true; });',
            errors: [ { message, line: 1, column: 67, endLine: 1, endColumn: 79 } ]
        },
        {
            code: 'it("title", function(done) { var callbacks = {}; callbacks.complete = done; ' +
                'callbacks.complete(); expect(true).to.be.true; });',
            errors: [ { message, line: 1, column: 99, endLine: 1, endColumn: 111 } ]
        },
        {
            code: 'it("title", function(done) { handler(function () { done(); expect(true).to.be.true; }); });',
            errors: [ { message, line: 1, column: 60, endLine: 1, endColumn: 72 } ]
        },
        {
            code: 'beforeEach(function(done) { done(); setupNextStep(); });',
            errors: [ { message, line: 1, column: 37, endLine: 1, endColumn: 52 } ]
        },
        {
            code: 'it("title", function(done) { let finish = done; done(); finish++; });',
            errors: [ { message, line: 1, column: 57, endLine: 1, endColumn: 65 } ]
        },
        {
            code: 'it("title", function(done) { var callbacks = { complete: done }; done(); callbacks.complete++; });',
            errors: [ { message, line: 1, column: 74, endLine: 1, endColumn: 94 } ]
        },
        {
            code:
                'it("title", function(done) { var callbacks = { complete: done }; done(); delete callbacks.complete; });',
            errors: [ { message, line: 1, column: 74, endLine: 1, endColumn: 99 } ]
        },
        {
            code: 'it("title", function(this: Mocha.Context, done) { done(); expect(true).to.be.true; });',
            languageOptions: typescriptLanguageOptions,
            errors: [ { message, line: 1, column: 59, endLine: 1, endColumn: 71 } ]
        },
        {
            code: 'it.skip("title", function(done) { done(); work(); });',
            errors: [ {
                message,
                line: 1,
                column: 43,
                endLine: 1,
                endColumn: 49
            } ],
            name: 'reports code after completion in a pending test'
        },
        {
            code: 'it("title", function(done) { if (error) { done(error); } work(); });',
            errors: [ {
                message,
                line: 1,
                column: 58,
                endLine: 1,
                endColumn: 64,
                suggestions: [ {
                    messageId: 'returnAfterReportingError',
                    output: 'it("title", function(done) { if (error) { done(error);\nreturn; } work(); });'
                } ]
            } ],
            name: 'suggests returning after reporting the error'
        },
        {
            code: 'it("title", function(done) { if (error) {done(error);}work(); });',
            errors: [ {
                message,
                line: 1,
                column: 55,
                endLine: 1,
                endColumn: 61,
                suggestions: [ {
                    messageId: 'returnAfterReportingError',
                    output: 'it("title", function(done) { if (error) {done(error);\nreturn;}work(); });'
                } ]
            } ],
            name: 'suggests returning when the later statement follows without whitespace'
        },
        {
            code: 'it("title", function(done) { if (error) { done(); } work(); });',
            errors: [ {
                message,
                line: 1,
                column: 53,
                endLine: 1,
                endColumn: 59
            } ],
            name: 'leaves a completion without an error unchanged'
        },
        {
            code: 'it("title", function(done) { if (error) { done(null, error); } work(); });',
            errors: [ {
                message,
                line: 1,
                column: 64,
                endLine: 1,
                endColumn: 70
            } ],
            name: 'leaves a completion with several arguments unchanged'
        },
        {
            code: 'it("title", function(done) { done(); if (error) { return; } work(); });',
            errors: [ {
                message,
                line: 1,
                column: 61,
                endLine: 1,
                endColumn: 67
            } ],
            name: 'leaves a branch without a completion call unchanged'
        },
        {
            code: 'it("title", function(done, first = done(), second = work()) {});',
            errors: [ { message, line: 1, column: 53, endLine: 1, endColumn: 59 } ],
            name: 'reports code after completion in parameter defaults'
        }
    ]
});
