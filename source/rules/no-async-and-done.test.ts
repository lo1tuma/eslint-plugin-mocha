import { meta, parseForESLint } from '@typescript-eslint/parser';
import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { noAsyncAndDoneRule } from './no-async-and-done.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });
const message = 'Do not use an async function together with a Mocha callback parameter';
const es6LanguageOptions = {
    sourceType: 'module',
    ecmaVersion: 8
} as const;
const typescriptLanguageOptions = { parser: { meta, parseForESLint } };

ruleTester.run('no-async-and-done', noAsyncAndDoneRule, {
    valid: [
        {
            code: 'describe("title", async function(done) {});',
            languageOptions: es6LanguageOptions,
            name: 'ignores suites'
        },
        'it("test", async (done = undefined) => {});',
        'it("test", async (...args) => {});',
        'it("title", function(done) {});',
        {
            code: 'it("title", async function() {});',
            languageOptions: es6LanguageOptions
        },
        {
            code: 'it("title", async function() { async function other(done) {} });',
            languageOptions: es6LanguageOptions
        },
        {
            code: 'it("title", function() { const other = async function(done) {}; });',
            languageOptions: es6LanguageOptions
        },
        {
            code: 'notMocha("title", async function(done) {});',
            languageOptions: es6LanguageOptions
        },
        {
            code: 'it("title", async function(this: Context) {});',
            languageOptions: typescriptLanguageOptions
        }
    ],

    invalid: [
        {
            code: 'it("title", async function(done) {});',
            languageOptions: es6LanguageOptions,
            errors: [ {
                message,
                column: 13,
                line: 1,
                endLine: 1,
                endColumn: 36,
                suggestions: [ { messageId: 'keepPromiseMode', output: 'it("title", async function() {});' } ]
            } ]
        },
        {
            code: 'it("title", async (done) => {});',
            languageOptions: es6LanguageOptions,
            errors: [ {
                message,
                column: 13,
                line: 1,
                endLine: 1,
                endColumn: 31,
                suggestions: [ { messageId: 'keepPromiseMode', output: 'it("title", async () => {});' } ]
            } ]
        },
        {
            code: 'it.only("title", async function(done) {});',
            languageOptions: es6LanguageOptions,
            errors: [ {
                message,
                column: 18,
                line: 1,
                endLine: 1,
                endColumn: 41,
                suggestions: [ { messageId: 'keepPromiseMode', output: 'it.only("title", async function() {});' } ]
            } ]
        },
        {
            code: 'before("title", async function(done) {});',
            languageOptions: es6LanguageOptions,
            errors: [ {
                message,
                column: 17,
                line: 1,
                endLine: 1,
                endColumn: 40,
                suggestions: [ { messageId: 'keepPromiseMode', output: 'before("title", async function() {});' } ]
            } ]
        },
        {
            code: 'beforeEach("title", async function(done) {});',
            languageOptions: es6LanguageOptions,
            errors: [ {
                message,
                column: 21,
                line: 1,
                endLine: 1,
                endColumn: 44,
                suggestions: [ { messageId: 'keepPromiseMode', output: 'beforeEach("title", async function() {});' } ]
            } ]
        },
        {
            code: 'after("title", async function(done) {});',
            languageOptions: es6LanguageOptions,
            errors: [ {
                message,
                column: 16,
                line: 1,
                endLine: 1,
                endColumn: 39,
                suggestions: [ { messageId: 'keepPromiseMode', output: 'after("title", async function() {});' } ]
            } ]
        },
        {
            code: 'afterEach("title", async function(done) {});',
            languageOptions: es6LanguageOptions,
            errors: [ {
                message,
                column: 20,
                line: 1,
                endLine: 1,
                endColumn: 43,
                suggestions: [ { messageId: 'keepPromiseMode', output: 'afterEach("title", async function() {});' } ]
            } ]
        },
        {
            code: 'it("title", async function(done) { class Sandbox { #eval = 1; } });',
            errors: [ {
                message,
                line: 1,
                column: 13,
                endLine: 1,
                endColumn: 66,
                suggestions: [ {
                    messageId: 'keepPromiseMode',
                    output: 'it("title", async function() { class Sandbox { #eval = 1; } });'
                } ]
            } ],
            name: 'suggests promise mode next to a private member named eval'
        }
    ]
});
