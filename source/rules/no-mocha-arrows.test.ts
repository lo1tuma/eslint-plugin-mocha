import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { noMochaArrowsRule } from './no-mocha-arrows.ts';

const ruleTester = new RuleTester({
    languageOptions: { ecmaVersion: 2017, sourceType: 'script' }
});
const expectedErrorMessage = 'Do not pass arrow functions to it()';
const errors = [ { message: expectedErrorMessage, column: 1, line: 1 } ];

ruleTester.run('no-mocha-arrows', noMochaArrowsRule, {
    valid: [
        'it()',
        'it(function() { assert(something, false); })',
        'it("should be false", function() { assert(something, false); })',
        'it.only()',
        'it(function(done) { assert(something, false); done(); })',
        'it(function*() { assert(something, false) })',
        'it(async function () { assert(something, false) })',

        // In those examples, `it` is not a global.
        'function it () {}; it(() => { console.log("okay") })',
        'function it () {}; it.only(() => { console.log("okay") })',
        'function it () {}; it(() => {}); it(() => {});',
        'foo("", () => {}); const it = () => {}; it("", () => {});'
    ],

    invalid: [
        {
            code: 'it(() => eval("this"));',
            output: null,
            errors
        },
        {
            code: 'it(() => () => eval("arguments"));',
            output: null,
            errors
        },
        {
            code: 'it(() => (0, eval)("this"));',
            output: 'it(function() { return (0, eval)("this"); });',
            errors
        },
        {
            code: 'it(() => eval?.("this"));',
            output: 'it(function() { return eval?.("this"); });',
            languageOptions: { ecmaVersion: 2020 },
            errors
        },
        {
            code: 'it(() => function () { return eval("this"); });',
            output: 'it(function() { return function () { return eval("this"); }; });',
            errors
        },
        {
            code: 'it("x", () => // keep\n {});',
            output: 'it("x", function() // keep\n {});',
            errors
        },
        {
            code: 'it(() => { assert(something, false); })',
            output: 'it(function() { assert(something, false); })',
            errors
        },
        {
            code: 'it(() => assert(something, false))',
            output: 'it(function() { return assert(something, false); })',
            errors
        },
        {
            code: 'it(() => (assert(something, false)))',
            output: 'it(function() { return (assert(something, false)); })',
            errors
        },
        {
            code: 'it("resolves", () => (\n  Promise.resolve(1)\n));',
            output: 'it("resolves", function() { return (\n  Promise.resolve(1)\n); });',
            errors
        },
        {
            code: 'it("x", () => ({ a: 1 }));',
            output: 'it("x", function() { return ({ a: 1 }); });',
            errors
        },
        {
            code: 'it(() => (\n// explain\ncheck() /* result */))',
            output: 'it(function() { return (\n// explain\ncheck() /* result */); })',
            errors
        },
        {
            code: 'class Child extends Base { register() { it(() => super.check()); } }',
            output: null,
            errors: [ { message: expectedErrorMessage, line: 1, column: 41, endLine: 1, endColumn: 64 } ]
        },
        {
            code: 'class Child extends Base { register() { it(() => () => super.check()); } }',
            output: null,
            errors: [ { message: expectedErrorMessage, line: 1, column: 41, endLine: 1, endColumn: 70 } ]
        },
        {
            code: 'class Child extends Base { register() { it((value = super.check()) => value); } }',
            output: null,
            errors: [ { message: expectedErrorMessage, line: 1, column: 41, endLine: 1, endColumn: 77 } ]
        },
        {
            code: 'it(() => ({ check() { return super.check(); } }));',
            output: 'it(function() { return ({ check() { return super.check(); } }); });',
            errors
        },
        {
            code: 'it(() => (class Child extends Base { value = (() => super.check())(); }));',
            output: 'it(function() { return (class Child extends Base { value = (() => super.check())(); }); });',
            languageOptions: { ecmaVersion: 2022 },
            errors
        },
        {
            code: 'it(() => this.check());',
            output: null,
            errors
        },
        {
            code: 'it(() => () => this.check());',
            output: null,
            errors
        },
        {
            code: 'function register(value) { it(() => arguments[0]); }',
            output: null,
            errors: [ { message: expectedErrorMessage, column: 28, endColumn: 50, line: 1, endLine: 1 } ]
        },
        {
            code: 'function register() { it(() => new.target); }',
            output: null,
            errors: [ { message: expectedErrorMessage, column: 23, endColumn: 43, line: 1, endLine: 1 } ]
        },
        {
            code: 'it(() => function () { return this.value + arguments[0]; });',
            output: 'it(function() { return function () { return this.value + arguments[0]; }; });',
            errors
        },
        {
            code: 'it(done => assert(something, false))',
            output: 'it(function(done) { return assert(something, false); })',
            errors
        },
        {
            code: 'it("should be false", () => { assert(something, false); })',
            output: 'it("should be false", function() { assert(something, false); })',
            errors
        },
        {
            code: 'it.only(() => { assert(something, false); })',
            output: 'it.only(function() { assert(something, false); })',
            errors: [ {
                message: 'Do not pass arrow functions to it.only()',
                column: 1,
                line: 1,
                endLine: 1,
                endColumn: 45
            } ]
        },
        {
            code: 'it((done) => { assert(something, false); })',
            output: 'it(function(done) { assert(something, false); })',
            errors
        },
        {
            code: 'it(done => { assert(something, false); })',
            output: 'it(function(done) { assert(something, false); })',
            errors
        },
        {
            code: 'it("should be false", () => {\n assert(something, false);\n})',
            output: 'it("should be false", function() {\n assert(something, false);\n})',
            errors
        },
        {
            code: 'it(async () => { assert(something, false) })',
            output: 'it(async function() { assert(something, false) })',
            errors
        },
        {
            code: 'it(async () => assert(something, false))',
            output: 'it(async function() { return assert(something, false); })',
            errors
        },
        {
            code: 'it(async done => assert(something, false))',
            output: 'it(async function(done) { return assert(something, false); })',
            errors
        },
        {
            code: 'it(async (done) => assert(something, false))',
            output: 'it(async function(done) { return assert(something, false); })',
            errors
        },
        {
            code: 'it(async() => assert(something, false))',
            output: 'it(async function() { return assert(something, false); })',
            errors
        },
        {
            code: 'it(/*one*/async/*two*/(done)/*three*/=>/*four*/assert(something, false))',
            output: 'it(/*one*/async function/*two*/(done)/*three*//*four*/ { return assert(something, false); })',
            errors
        },
        {
            code: 'it(() => \n//hello\nassert(hello, false))',
            output: 'it(function() {\n//hello\nreturn assert(hello, false); })',
            errors
        },
        {
            code: 'it(() => \n//hello\t\nassert(hello, false))',
            output: 'it(function() {\n//hello\t\nreturn assert(hello, false); })',
            errors
        },
        {
            code: 'it(() =>  \n//hello\nassert(hello, false))',
            output: 'it(function() {\n//hello\nreturn assert(hello, false); })',
            errors
        },
        {
            code: 'it(() =>\n//hello  \nassert(hello, false))',
            output: 'it(function() {\n//hello  \nreturn assert(hello, false); })',
            errors
        },
        {
            code: 'const foo = () => {}; foo("", () => {}); it(() => { assert(something, false); })',
            output: 'const foo = () => {}; foo("", () => {}); it(function() { assert(something, false); })',
            errors: [ { message: expectedErrorMessage, column: 42, line: 1, endLine: 1, endColumn: 81 } ]
        },
        {
            code: 'it(() => /* why */ { check(); });',
            output: 'it(function()/* why */ { check(); });',
            languageOptions: { ecmaVersion: 2017 },
            errors,
            name: 'keeps a block comment before the body'
        },
        {
            code: 'it(() => { class Fixture { read = () => this; } });',
            output: 'it(function() { class Fixture { read = () => this; } });',
            languageOptions: { ecmaVersion: 2022 },
            errors,
            name: 'ignores this in a class field arrow'
        },
        {
            code: 'it(() => { check(import.meta.url); });',
            output: 'it(function() { check(import.meta.url); });',
            languageOptions: { ecmaVersion: 2020, sourceType: 'module' },
            errors,
            name: 'ignores import.meta'
        }
    ]
});
