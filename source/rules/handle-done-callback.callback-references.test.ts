import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { handleDoneCallbackRule } from './handle-done-callback.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });
const message = 'Expected "done" callback to be handled.';

ruleTester.run('handle-done-callback', handleDoneCallbackRule, {
    valid: [
        {
            code: 'it("title", function (done) { let first = done; const next = first; first = noop; next(); });',
            name: 'allows completing through an alias of a variable that changes later'
        },
        {
            code: 'it("title", function (done) { const [ , finish ] = [ , done ]; finish(); });',
            name: 'allows completing through an array with a hole'
        },
        {
            code: 'it("title", function (done) { for (const [ name ] of entries) { log(name); } done(); });',
            name: 'allows completing after destructuring the entries of a loop'
        },
        {
            code:
                'it("title", function (done) { const { nested: { value }, ...rest } = input; log(value, rest); done(); });',
            name: 'allows completing after nested and rest destructuring'
        },
        {
            code: 'it("title", function (done) { const next = done; run(function () { next(); }); });',
            name: 'allows completing through an alias in a nested function'
        },
        {
            code: 'it("title", function (done) { const first = done; const next = first; run(function () { ' +
                'next(); }); });',
            name: 'allows completing through a chain of aliases in a nested function'
        },
        {
            code: 'it("title", function (done) { done.call(null); });',
            name: 'allows completing with call()'
        },
        {
            code: 'it("title", function (done) { done.apply(null, []); });',
            name: 'allows completing with apply()'
        },
        {
            code: 'it("title", function (done) { run(done.bind(null, null)); });',
            name: 'allows handing off a bound callback'
        },
        {
            code: 'it("title", function (done) { const finish = done.bind(null, null); finish(); });',
            name: 'allows calling a bound callback'
        },
        {
            code: 'it("title", function (done) { (0, done)(); });',
            name: 'allows completing through a sequence expression'
        },
        {
            code: 'it("title", function (done) { const [ finish ] = [ done ]; finish(); });',
            name: 'allows completing through array destructuring'
        },
        {
            code: 'it("title", function (done) { const { finish } = { finish: done }; finish(); });',
            name: 'allows completing through object destructuring'
        },
        {
            code: 'it("title", function (done) { const callbacks = { finish: done }; const { finish: end = noop } ' +
                '= callbacks; end(); });',
            name: 'allows completing through a destructured property with another name'
        },
        {
            code: 'it("title", function (done) { const callbacks = [ done ]; callbacks[0](); });',
            name: 'allows completing through an array element'
        }
    ],

    invalid: [
        {
            code: 'it("title", function (done) { let next = done; next = noop; run(function () { next(); }); });',
            errors: [ { message, line: 1, column: 23, endLine: 1, endColumn: 27 } ],
            name: 'reports a nested function that calls a replaced alias'
        },
        {
            code: 'it("title", function (done) { done.toString(); });',
            errors: [ { message, line: 1, column: 23, endLine: 1, endColumn: 27 } ],
            name: 'reports reading another method of the callback'
        },
        {
            code: 'it("title", function (done) { (done, noop)(); });',
            errors: [ { message, line: 1, column: 23, endLine: 1, endColumn: 27 } ],
            name: 'reports a sequence expression that discards the callback'
        },
        {
            code: 'it("title", function (done) { const [ , finish ] = [ done, noop ]; finish(); });',
            errors: [ { message, line: 1, column: 23, endLine: 1, endColumn: 27 } ],
            name: 'reports calling another array element'
        },
        {
            code: 'it("title", function (done) { const { finish } = { finish: noop, other: done }; finish(); });',
            errors: [ { message, line: 1, column: 23, endLine: 1, endColumn: 27 } ],
            name: 'reports calling another destructured property'
        },
        {
            code: 'it("title", function (done) { const { [name]: finish } = { finish: done }; finish(); });',
            errors: [ { message, line: 1, column: 23, endLine: 1, endColumn: 27 } ],
            name: 'reports calling a dynamically destructured property'
        },
        {
            code: 'it("title", function (done) { var first = second; var second = first; run(function () { ' +
                'first(); }); });',
            errors: [ { message, line: 1, column: 23, endLine: 1, endColumn: 27 } ],
            name: 'reports aliases that refer to each other'
        }
    ]
});
