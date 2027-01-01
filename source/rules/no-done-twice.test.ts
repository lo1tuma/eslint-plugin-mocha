import { meta, parseForESLint } from '@typescript-eslint/parser';
import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { noDoneTwiceRule } from './no-done-twice.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });
const message = 'Do not call the Mocha callback more than once';
const typescriptLanguageOptions = { parser: { meta, parseForESLint } };

ruleTester.run('no-done-twice', noDoneTwiceRule, {
    valid: [
        {
            code: 'it("title", function (done) { try { try { return done(); } finally { } } ' +
                'catch (error) { done(error); } });',
            name: 'allows a completion in a catch block after a try block that returns'
        },
        {
            code: 'it("title", function (done) { try { check(); done(); } catch (error) { while (retry()) { ' +
                'wait(); } done(error); } });',
            name: 'allows completing after a loop in a catch block'
        },
        {
            code: 'it("title", function (done) { try { check(); done(); } catch (error) { done(error); } });',
            name: 'allows completing in a catch block after a completion that ends the try block'
        },
        {
            code:
                'it("title", function (done) { try { if (ready) { done(); } else { done(reason); } } catch (error) { done(error); } });',
            name: 'allows completing in a catch block after branches that end the try block'
        },
        {
            code:
                'it("title", function (done) { try { check(); done(); } catch (error) { done(error); } finally { cleanup(); } });',
            name: 'allows completing in a catch block before a finally block'
        },
        {
            code:
                'it("title", function (done) { try { try { check(); } finally { cleanup(); } done(); } catch (error) { log(error); done(error); } });',
            name: 'allows completing in an outer catch block'
        },
        'it("title", function(done) { done(); });',
        'it("title", function(done) { const foo = done; foo(); });',
        'it("title", function(finish) { finish(); });',
        'it("title", function() { work(); });',
        'it("title", function([finish]) { finish(); });',
        'it("title", function(done) { return done(); done(); });',
        'it("title", function(done) { if (failed) { done(error); } else { done(); } });',
        'it("title", function(done) { var finish = done; if (failed) { finish(error); } else { done(); } });',
        'it("title", function(done) { if (failed) { setTimeout(done, 0); } else { done(); } });',
        'it("title", function(done) { var finish = done; if (failed) { setTimeout(finish, 0); } else { done(); } });',
        'it("title", function(done) { var callbacks = { complete: done }; if (failed) { setTimeout(callbacks.complete, 0); } else { callbacks.complete(); } });',
        'it("title", function(done) { let finish = done; finish++; done(); });',
        'it("title", function(done) { var callbacks = { complete: done }; callbacks.complete++; done(); });',
        'it("title", function(done) { var callbacks = { complete: done }; delete callbacks.complete; done(); });',
        'it("title", function(done) { getCallbacks().complete = done; done(); });',
        'it("title", function(done) { handler(function () { done(); done(); }); });',
        'beforeEach(function(done) { done(); });',
        'notMocha("title", function(done) { done(); done(); });',

        {
            code: 'it("title", function(done) { let a, b; while (check()) { b = { x: done }; } ' +
                'while (check() && work()) { b = done; } for (a = b; check(); work()) {} });',
            name: 'finishes when a loop follows a copy of the callback or its container'
        },
        {
            code: 'it("title", function(this: Mocha.Context, finish) { finish(); });',
            languageOptions: typescriptLanguageOptions
        },
        {
            code: 'it("title", function(done) { load(function () { done(); }); done(); });',
            name: 'ignores completions inside nested callbacks'
        },
        {
            code: 'it("title", function(done) { const finish = done; done = noop; while (check()) { ' +
                'done(); } finish(); });',
            name: 'ignores loop calls to a callback variable that was replaced before the loop'
        },
        {
            code: 'it("title", function(done) { let next = noop; if (failed) { done(error); } else ' +
                '{ next = done; } next(); });',
            name: 'ignores an alias that only holds the callback on paths without a completion'
        },
        {
            code: 'it("title", function(done) { let next = done; while (check()) { next(); next = noop; } });',
            name: 'ignores an alias that is replaced after each completion in a loop'
        }
    ],

    invalid: [
        {
            code:
                'it("title", function (done) { class Stub { end = done; } const stub = new Stub(); stub.end(); done(); });',
            errors: [ { message, line: 1, column: 95, endLine: 1, endColumn: 101 } ],
            name: 'reports a completion after calling the callback in a class field'
        },
        {
            code: 'it("title", function (done) { done(); done.call(null); });',
            errors: [ { message, line: 1, column: 39, endLine: 1, endColumn: 54 } ],
            name: 'reports a repeated completion with call()'
        },
        {
            code: 'it("title", function (done) { done(); setTimeout(done.bind(null), 0); });',
            errors: [ { message, line: 1, column: 39, endLine: 1, endColumn: 69 } ],
            name: 'reports scheduling a bound callback after a completion'
        },
        {
            code: 'it("title", function (done) { const [ finish ] = [ done ]; done(); finish(); });',
            errors: [ { message, line: 1, column: 68, endLine: 1, endColumn: 76 } ],
            name: 'reports a repeated completion through array destructuring'
        },
        {
            code: 'it("title", function (done) { const callbacks = { finish: done }; const { finish } = ' +
                'callbacks; done(); finish(); });',
            errors: [ { message, line: 1, column: 105, endLine: 1, endColumn: 113 } ],
            name: 'reports a repeated completion through object destructuring'
        },
        {
            code: 'it("title", function (done) { try { done(); new Cleanup; } catch (error) { done(error); } });',
            errors: [ { message, line: 1, column: 76, endLine: 1, endColumn: 87 } ],
            name: 'reports a completion in a catch block when a constructor after the first completion can throw'
        },
        {
            code: 'it("title", function (done) { try { done(); import(name); } catch (error) { done(error); } });',
            errors: [ { message, line: 1, column: 77, endLine: 1, endColumn: 88 } ],
            name: 'reports a completion in a catch block when a dynamic import after the first completion can throw'
        },
        {
            code: 'it("title", function (done) { try { prepare(); try { if (ready) { return done(); } } finally { ' +
                'cleanup(); } } catch (error) { done(error); } });',
            errors: [ { message, line: 1, column: 127, endLine: 1, endColumn: 138 } ],
            name: 'reports a completion in a catch block when a finally block throws after a returned completion'
        },
        {
            code: 'it("title", function (done) { try { done(); check(); } catch (error) { done(error); } });',
            errors: [ { message, line: 1, column: 72, endLine: 1, endColumn: 83 } ],
            name: 'reports a completion in a catch block when code after the first completion can throw'
        },
        {
            code:
                'it("title", function (done) { try { done(); if (value.ready) { stop = true; } } catch (error) { done(error); } });',
            errors: [ { message, line: 1, column: 97, endLine: 1, endColumn: 108 } ],
            name: 'reports a completion in a catch block when a property access after the first completion can throw'
        },
        {
            code: 'it("title", function (done) { try { done(); throw reason; } catch (error) { done(error); } });',
            errors: [ { message, line: 1, column: 77, endLine: 1, endColumn: 88 } ],
            name: 'reports a completion in a catch block after a completed try block throws'
        },
        {
            code: 'it("title", function (done) { try { check(); return done(); } finally { done(); } });',
            errors: [ { message, line: 1, column: 73, endLine: 1, endColumn: 79 } ],
            name: 'reports a completion in a finally block after a returned completion'
        },
        {
            code: 'it("title", function(done) { let callbacks = { complete: done }; callbacks = { ' +
                'complete: callbacks.complete, retries: 1 }; callbacks.complete(); callbacks.complete(); });',
            errors: [ { message, line: 1, column: 146, endLine: 1, endColumn: 166 } ],
            name: 'reports a repeated completion through a container that is rebuilt from itself'
        },
        {
            code: 'it("title", function(done) { done(); while (done()) { done(); } });',
            errors: [
                { message, line: 1, column: 45, endLine: 1, endColumn: 51 },
                { message, line: 1, column: 55, endLine: 1, endColumn: 61 }
            ],
            name: 'reports completions in the condition and body of a loop'
        },
        {
            code: 'it("title", function(done) { done(); done(); });',
            errors: [ { message, line: 1, column: 38, endLine: 1, endColumn: 44 } ]
        },
        {
            code: 'it("title", function(done) { const foo = done; foo(); foo(); });',
            errors: [ { message, line: 1, column: 55, endLine: 1, endColumn: 60 } ]
        },
        {
            code: 'it("title", function(finish) { finish(); finish(); });',
            errors: [ { message, line: 1, column: 42, endLine: 1, endColumn: 50 } ]
        },
        {
            code: 'it("title", function(done) { if (failed) { done(error); } done(); });',
            errors: [ { message, line: 1, column: 59, endLine: 1, endColumn: 65 } ]
        },
        {
            code: 'it("title", function(done) { var finish = done; finish(); finish(); });',
            errors: [ { message, line: 1, column: 59, endLine: 1, endColumn: 67 } ]
        },
        {
            code: 'it("title", function(done) { var finish = done; if (failed) { finish(error); } else { done(); } ' +
                'finish(); });',
            errors: [ { message, line: 1, column: 97, endLine: 1, endColumn: 105 } ]
        },
        {
            code: 'it("title", function(done) { setTimeout(done, 0); done(); });',
            errors: [ { message, line: 1, column: 51, endLine: 1, endColumn: 57 } ]
        },
        {
            code: 'it("title", function(done) { done(); setTimeout(done, 0); });',
            errors: [ { message, line: 1, column: 38, endLine: 1, endColumn: 57 } ]
        },
        {
            code: 'it("title", function(done) { var finish = done; setTimeout(finish, 0); finish(); });',
            errors: [ { message, line: 1, column: 72, endLine: 1, endColumn: 80 } ]
        },
        {
            code: 'it("title", function(done) { var callbacks = { complete: done }; ' +
                'setTimeout(callbacks.complete, 0); callbacks.complete(); });',
            errors: [ { message, line: 1, column: 101, endLine: 1, endColumn: 121 } ]
        },
        {
            code: 'it("title", function(done) { let finish; finish = done; finish(); finish(); });',
            errors: [ { message, line: 1, column: 67, endLine: 1, endColumn: 75 } ]
        },
        {
            code: 'it("title", function(done) { var callbacks = {}; callbacks.complete = done; ' +
                'callbacks.complete(); callbacks.complete(); });',
            errors: [ { message, line: 1, column: 99, endLine: 1, endColumn: 119 } ]
        },
        {
            code: 'it("title", function(done) { var callbacks = {}; callbacks["complete"] = done; ' +
                'callbacks.complete(); callbacks.complete(); });',
            errors: [ { message, line: 1, column: 102, endLine: 1, endColumn: 122 } ]
        },
        {
            code: 'beforeEach(function(done) { done(); done(); });',
            errors: [ { message, line: 1, column: 37, endLine: 1, endColumn: 43 } ]
        },
        {
            code: 'it("title", function(this: Mocha.Context, finish) { finish(); finish(); });',
            languageOptions: typescriptLanguageOptions,
            errors: [ { message, line: 1, column: 63, endLine: 1, endColumn: 71 } ]
        },
        {
            code: 'it.skip("title", function(done) { done(); done(true); });',
            errors: [ {
                message,
                line: 1,
                column: 43,
                endLine: 1,
                endColumn: 53
            } ],
            name: 'reports repeated completion in a pending test'
        }
    ]
});
