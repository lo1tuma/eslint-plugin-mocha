import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { noReturnAndDoneRule } from './no-return-and-done.ts';
import { noReturnFromAsyncRule } from './no-return-from-async.ts';

const ruleTester = new RuleTester();
const messageId = 'unexpectedReturnWithCallback';
const expressionsUnableToStartStatement = [
    '[ first, second ].forEach(done)',
    '`title`.replace("title", done)',
    '/title/u.exec(done)',
    '{ run() {} }.run(done)',
    'function () {}.call(done)',
    'async function () {}.call(done)',
    'class { static run() {} }.run(done)'
];

ruleTester.run('no-return-and-done', noReturnAndDoneRule, {
    valid: [],
    invalid: [
        ...expressionsUnableToStartStatement.map(function (expression) {
            return {
                code: `it("title", (done) => { prepare()\nreturn ${expression} });`,
                errors: [ {
                    messageId,
                    line: 2,
                    column: 1,
                    endLine: 2,
                    endColumn: expression.length + 8,
                    suggestions: []
                } ],
                name: `keeps the return in front of \`${expression}\``
            };
        }),
        {
            code: 'it("title", (done) => { prepare()\nreturn async.each(entries, done) });',
            errors: [ {
                messageId,
                line: 2,
                column: 1,
                endLine: 2,
                endColumn: 33,
                suggestions: [ {
                    messageId: 'completeThroughCallback',
                    output: 'it("title", (done) => { prepare()\nasync.each(entries, done) });'
                } ]
            } ],
            name: 'suggests removing the return in front of a value named async'
        },
        {
            code: 'it("title", (done) => async function () {}.call(done));',
            errors: [ {
                messageId: 'implicitReturnWithCallback',
                line: 1,
                column: 23,
                endLine: 1,
                endColumn: 54,
                suggestions: []
            } ],
            name: 'keeps an arrow function that returns the result of an async function expression'
        },
        {
            code: 'it("title", (done) => function () {}.call(done));',
            errors: [ {
                messageId: 'implicitReturnWithCallback',
                line: 1,
                column: 23,
                endLine: 1,
                endColumn: 48,
                suggestions: []
            } ],
            name: 'keeps an arrow function that returns the result of a function expression'
        },
        {
            code: 'it("title", (done) => class { static run() {} }.run(done));',
            errors: [ {
                messageId: 'implicitReturnWithCallback',
                line: 1,
                column: 23,
                endLine: 1,
                endColumn: 58,
                suggestions: []
            } ],
            name: 'keeps an arrow function that returns the result of a class expression'
        },
        {
            code: 'it("title", (done) => [ first, second ].forEach(done));',
            errors: [ {
                messageId: 'implicitReturnWithCallback',
                line: 1,
                column: 23,
                endLine: 1,
                endColumn: 54,
                suggestions: [ {
                    messageId: 'completeThroughCallback',
                    output: 'it("title", (done) => { [ first, second ].forEach(done); });'
                } ]
            } ],
            name: 'suggests a block for an arrow function that starts with an array'
        }
    ]
});

ruleTester.run('no-return-from-async', noReturnFromAsyncRule, {
    valid: [],
    invalid: [
        {
            code: 'it("title", async () => { return function () {}.call(); });',
            errors: [ {
                messageId: 'unexpectedReturnWithAsync',
                line: 1,
                column: 27,
                endLine: 1,
                endColumn: 56,
                suggestions: [ {
                    messageId: 'awaitWithoutReturning',
                    output: 'it("title", async () => { await function () {}.call(); });'
                } ]
            } ],
            name: 'suggests awaiting the result of a function expression'
        },
        {
            code: 'it("title", async () => function () {}.call());',
            errors: [ {
                messageId: 'implicitReturnWithAsync',
                line: 1,
                column: 25,
                endLine: 1,
                endColumn: 46,
                suggestions: [ {
                    messageId: 'awaitWithoutReturning',
                    output: 'it("title", async () => { await function () {}.call(); });'
                } ]
            } ],
            name: 'suggests awaiting the result of a function expression in an arrow function'
        }
    ]
});
