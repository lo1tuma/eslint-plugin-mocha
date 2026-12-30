import { meta, parseForESLint } from '@typescript-eslint/parser';
import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { noSynchronousTestsRule } from './no-synchronous-tests.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });

ruleTester.run('no-synchronous-tests', noSynchronousTestsRule, {
    valid: [
        'it();',
        'it("");',
        'it("", function () { return promise(); });',
        'it("", function () { var promise = myFn(); return promise; });',
        'var someFn = function(){ }; it("", someFn);',
        'it("", function (done) { });',
        'it("", function (done) { done(); });',
        'it("", function (callback) { callback(); });',
        'it("", function (done) { if (a) { done(); } });',
        'it("", function (done) { function foo() { done(); } });',
        'it("", function (done) { setTimeout(done, 300); });',
        'it("", function (done) { done(new Error("foo")); });',
        'it("", function (done) { promise.then(done).catch(done); });',
        'it.only("", function (done) { done(); });',
        'test("", function (done) { done(); });',
        'test.only("", function (done) { done(); });',
        'before(function (done) { done(); });',
        'after(function (done) { done(); });',
        'beforeEach(function (done) { done(); });',
        'afterEach(function (done) { done(); });',
        'ignoredFunction(function () { });',
        'var foo = function () { };',
        {
            code: 'it("", (done) => { done(); });',
            languageOptions: { ecmaVersion: 6 }
        },
        {
            code: 'it("", () => { return promise(); });',
            languageOptions: { ecmaVersion: 6 }
        },
        {
            code: 'it("", () => promise() );',
            languageOptions: { ecmaVersion: 6 }
        },
        {
            code: 'it("", () => promise );',
            languageOptions: { ecmaVersion: 6 }
        },
        {
            code: 'it("", () => promise.then() );',
            languageOptions: { ecmaVersion: 6 }
        },
        {
            code: 'it("", async function () { });',
            languageOptions: { ecmaVersion: 8 }
        },
        {
            code: 'it("", async function () { return true; });',
            languageOptions: { ecmaVersion: 8 }
        },
        {
            code: 'it("", async function (val) { return await new Promise((resolve) => { resolve(val); }); });',
            languageOptions: { ecmaVersion: 8 }
        },
        {
            code: 'before("", async function () { });',
            languageOptions: { ecmaVersion: 8 }
        },
        {
            code: 'beforeEach("", async function () { });',
            languageOptions: { ecmaVersion: 8 }
        },
        {
            code: 'after("", async function () { });',
            languageOptions: { ecmaVersion: 8 }
        },
        {
            code: 'afterEach("", async function () { });',
            languageOptions: { ecmaVersion: 8 }
        },
        {
            code: 'it("", function (done) { done(); });',
            options: [],
            name: 'allows callback tests with default options'
        },
        {
            code: 'it("", function (done) { done(); });',
            options: [ {} ],
            name: 'allows callback tests with empty options'
        },
        {
            code:
                'describe("Some tests", function () {it("should do something", async function () {await Promise.resolve(true);});});',
            options: [ {} ],
            name: 'allows async tests inside suites'
        },
        {
            code: 'it("", function () { if (cached) { return load(); } else { return fetch(); } });',
            name: 'allows returned promises inside branches'
        },
        {
            code: 'it("", function () { try { return load(); } finally { cleanup(); } });',
            name: 'allows a returned promise inside a try block'
        },
        {
            code: 'it("", function (this: Mocha.Context, done) { done(); });',
            languageOptions: { parser: { meta, parseForESLint } },
            name: 'allows a callback after a typed this parameter'
        }
    ],

    invalid: [
        {
            code: 'it("", function () {});',
            errors: [ { message: 'Unexpected synchronous test.', column: 8, line: 1, endLine: 1, endColumn: 22 } ]
        },
        {
            code: 'it("", function () { callback(); });',
            errors: [ { message: 'Unexpected synchronous test.', column: 8, line: 1, endLine: 1, endColumn: 35 } ]
        },
        {
            code: 'it(function () { return; });',
            errors: [ { message: 'Unexpected synchronous test.', column: 4, line: 1, endLine: 1, endColumn: 27 } ]
        },
        {
            code: 'it("", function () { return "a string" });',
            errors: [ { message: 'Unexpected synchronous test.', column: 8, line: 1, endLine: 1, endColumn: 41 } ]
        },
        {
            code: 'it("", () => "not-a-promise" );',
            languageOptions: { ecmaVersion: 6 },
            errors: [ { message: 'Unexpected synchronous test.', column: 8, line: 1, endLine: 1, endColumn: 29 } ]
        },
        {
            code: 'specify("", function () {});',
            errors: [ { message: 'Unexpected synchronous test.', column: 13, line: 1, endLine: 1, endColumn: 27 } ]
        },
        {
            code: 'specify.only("", function () {});',
            errors: [ { message: 'Unexpected synchronous test.', column: 18, line: 1, endLine: 1, endColumn: 32 } ]
        },
        {
            code: 'before("", function () {});',
            errors: [ { message: 'Unexpected synchronous test.', column: 12, line: 1, endLine: 1, endColumn: 26 } ]
        },
        {
            code: 'it("", function () { return promise(); });',
            options: [ { allowedAsyncMethods: [ 'callback', 'async' ] } ],
            errors: [ { message: 'Unexpected synchronous test.', column: 8, line: 1, endLine: 1, endColumn: 41 } ],
            name: 'reports returned promises when only callbacks and async are allowed'
        },
        {
            code: 'it("", function () { throw error; });',
            errors: [ {
                message: 'Unexpected synchronous test.',
                line: 1,
                column: 8,
                endLine: 1,
                endColumn: 36
            } ],
            name: 'reports a test that only throws'
        },
        ...[
            'function () { return undefined; }',
            '() => undefined',
            'function (done = noop) { check(); }',
            'function (...args) { check(); }',
            'function () { items.map(function (item) { return item.id; }); }'
        ]
            .map(function (callback) {
                return {
                    code: `it("", ${callback});`,
                    errors: [ {
                        message: 'Unexpected synchronous test.',
                        line: 1,
                        column: 8,
                        endLine: 1,
                        endColumn: 8 + callback.length
                    } ],
                    name: `reports ${callback}`
                };
            })
    ]
});
