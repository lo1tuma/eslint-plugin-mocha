import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { noReturnAndDoneRule } from './no-return-and-done.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });
const message = 'Unexpected use of `return` in a test with callback';
const es6LanguageOptions = {
    sourceType: 'module',
    ecmaVersion: 6
} as const;

ruleTester.run('no-return-and-done', noReturnAndDoneRule, {
    valid: [
        'it("title", function(done) { done(); });',
        'it("title", function(done) { foo.then(function() { return done(); }); });',
        'it("title", function(done) { foo(function() { return done(); }); });',
        'it("title", function() { return foo(); });',
        'it.only("title", function(done) { done(); });',
        'it.only("title", function(done) { foo.then(function() { return done(); }); });',
        'it.only("title", function(done) { foo(function() { return done(); }); });',
        'it.only("title", function() { return foo(); });',
        'before("title", function(done) { done(); });',
        'before("title", function(done) { foo.then(function() { return done(); }); });',
        'before("title", function(done) { foo(function() { return done(); }); });',
        'before("title", function() { return foo(); });',
        'after("title", function(done) { done(); });',
        'after("title", function(done) { foo.then(function() { return done(); }); });',
        'after("title", function(done) { foo(function() { return done(); }); });',
        'after("title", function() { return foo(); });',
        'function foo(done) { return foo.then(done); }',
        'var foo = function(done) { return foo.then(done); }',
        'notMocha("title", function(done) { return foo.then(done); })',
        {
            code: 'it("title", (done) => { done(); });',
            languageOptions: es6LanguageOptions
        },
        {
            code: 'it("title", (done) => { foo.then(function() { return done(); }); });',
            languageOptions: es6LanguageOptions
        },
        {
            code: 'it("title", (done) => { foo(function() { return done(); }); });',
            languageOptions: es6LanguageOptions
        },
        {
            code: 'it("title", () => { return foo(); });',
            languageOptions: es6LanguageOptions
        },
        // Allowed return statements
        'it("title", function(done) { return; });',
        'it("title", function(done) { return undefined; });',
        'it("title", function(done) { return null; });',
        'it("title", function(done) { return "3"; });',
        'it("title", function(done) { return done(); });',
        'it("title", function(done) { return done(error); });'
    ],

    invalid: [
        {
            code: 'it("title", function(done) { return foo.then(done); });',
            errors: [ {
                message,
                column: 30,
                line: 1,
                endLine: 1,
                endColumn: 52,
                suggestions: [ {
                    messageId: 'completeThroughCallback',
                    output: 'it("title", function(done) { foo.then(done); });'
                } ]
            } ]
        },
        {
            code: 'it("title", function(done) { return foo.then(function() { done(); }).catch(done); });',
            errors: [ {
                message,
                column: 30,
                line: 1,
                endLine: 1,
                endColumn: 82,
                suggestions: [ {
                    messageId: 'completeThroughCallback',
                    output: 'it("title", function(done) { foo.then(function() { done(); }).catch(done); });'
                } ]
            } ]
        },
        {
            code: 'it("title", function(done) { var foo = bar(); return foo.then(function() { done(); }); });',
            errors: [ { message, column: 47, line: 1, endLine: 1, endColumn: 87 } ]
        },
        {
            code: 'it("title", (done) => { return foo.then(function() { done(); }).catch(done); });',
            languageOptions: es6LanguageOptions,
            errors: [ {
                message,
                column: 25,
                line: 1,
                endLine: 1,
                endColumn: 77,
                suggestions: [ {
                    messageId: 'completeThroughCallback',
                    output: 'it("title", (done) => { foo.then(function() { done(); }).catch(done); });'
                } ]
            } ]
        },
        {
            code: 'it("title", (done) => foo.then(function() { done(); }));',
            languageOptions: es6LanguageOptions,
            errors: [ {
                message: 'Confusing implicit return in a test with callback',
                column: 23,
                line: 1,
                endLine: 1,
                endColumn: 55
            } ]
        },
        {
            code: 'it.only("title", function(done) { return foo.then(done); });',
            errors: [ {
                message,
                column: 35,
                line: 1,
                endLine: 1,
                endColumn: 57,
                suggestions: [ {
                    messageId: 'completeThroughCallback',
                    output: 'it.only("title", function(done) { foo.then(done); });'
                } ]
            } ]
        },
        {
            code: 'before("title", function(done) { return foo.then(done); });',
            errors: [ {
                message,
                column: 34,
                line: 1,
                endLine: 1,
                endColumn: 56,
                suggestions: [ {
                    messageId: 'completeThroughCallback',
                    output: 'before("title", function(done) { foo.then(done); });'
                } ]
            } ]
        },
        {
            code: 'beforeEach("title", function(done) { return foo.then(done); });',
            errors: [ {
                message,
                column: 38,
                line: 1,
                endLine: 1,
                endColumn: 60,
                suggestions: [ {
                    messageId: 'completeThroughCallback',
                    output: 'beforeEach("title", function(done) { foo.then(done); });'
                } ]
            } ]
        },
        {
            code: 'after("title", function(done) { return foo.then(done); });',
            errors: [ {
                message,
                column: 33,
                line: 1,
                endLine: 1,
                endColumn: 55,
                suggestions: [ {
                    messageId: 'completeThroughCallback',
                    output: 'after("title", function(done) { foo.then(done); });'
                } ]
            } ]
        },
        {
            code: 'afterEach("title", function(done) { return foo.then(done); });',
            errors: [ {
                message,
                column: 37,
                line: 1,
                endLine: 1,
                endColumn: 59,
                suggestions: [ {
                    messageId: 'completeThroughCallback',
                    output: 'afterEach("title", function(done) { foo.then(done); });'
                } ]
            } ]
        },
        {
            code: 'afterEach("title", function(done) { return foo; });',
            errors: [ { message, column: 37, line: 1, endLine: 1, endColumn: 48 } ]
        },
        {
            code: 'afterEach("title", function(done) { return done; });',
            errors: [ { message, column: 37, line: 1, endLine: 1, endColumn: 49 } ]
        },
        {
            code: 'afterEach("title", function(done) { return done.foo(); });',
            errors: [ { message, column: 37, line: 1, endLine: 1, endColumn: 55 } ]
        },
        {
            code: 'afterEach("title", function(done) { return foo.done(); });',
            errors: [ { message, column: 37, line: 1, endLine: 1, endColumn: 55 } ]
        },
        {
            code: 'afterEach("title", function(end) { return done(); });',
            errors: [ { message, column: 36, line: 1, endLine: 1, endColumn: 50 } ]
        },
        {
            code: 'it("title", function(done) { return load(other); });',
            errors: [ {
                message,
                line: 1,
                column: 30,
                endLine: 1,
                endColumn: 49
            } ],
            name: 'leaves a returned call without the callback unchanged'
        },
        {
            code: 'it("title", async function(done) { return load(done); });',
            errors: [ {
                message,
                line: 1,
                column: 36,
                endLine: 1,
                endColumn: 54
            } ],
            name: 'leaves an async function with a callback unchanged'
        }
    ]
});
