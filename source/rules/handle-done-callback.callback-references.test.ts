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
            code: 'it("title", function (done) { let result; done(result); });',
            name: 'allows completing with a variable that has no value'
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
            code: 'it("title", function (done) { function poll() { if (ready) { done(); } else { ' +
                'setTimeout(poll, 10); } } poll(); });',
            name: 'allows a function that repeats itself until it completes'
        },
        {
            code: 'it("title", function (done) { const finish = () => { done(); }; run(finish); });',
            name: 'allows handing off a named function that completes'
        },
        {
            code: 'it("title", function (done) { run(finish); function finish() { done(); } });',
            name: 'allows handing off a function that is declared later'
        },
        {
            code: 'it("title", function (done) { const finish = () => { done(); }; run({ callback: finish }); });',
            name: 'allows handing off a named function in an object'
        },
        {
            code: 'it("title", function (done) { const finish = () => { done(); }; finish(); });',
            name: 'allows calling a local function that completes'
        },
        {
            code: 'it("title", function (done) { const first = () => { second(); }; const second = () => { ' +
                'done(); }; run(first); });',
            name: 'allows a local function that completes through another one'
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
            code: 'it("title", function (done) { const finish = done.bind(null); run(() => { finish(); }); });',
            name: 'allows calling a stored bound callback in a nested function'
        },
        {
            code: 'it("title", function (done) { const finish = done.bind(null); run(() => { run(finish); }); });',
            name: 'allows passing a stored bound callback in a nested function'
        },
        {
            code:
                'it("title", function (done) { const finish = done.bind(null).bind(null); run(() => { finish(); }); });',
            name: 'allows calling a callback that was bound twice in a nested function'
        },
        {
            code:
                'it("title", function (done) { const first = done.bind(null); const second = first; run(() => { second(); }); });',
            name: 'allows calling another name of a bound callback in a nested function'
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
            code: 'it("title", function (done) { const finish = other.bind(null); run(() => { finish(); }); });',
            errors: [ { message, line: 1, column: 23, endLine: 1, endColumn: 27 } ],
            name: 'reports calling another bound function in a nested function'
        },
        {
            code: 'it("title", function (done) { const finish = done.bind(null); run(() => { finish; }); });',
            errors: [ { message, line: 1, column: 23, endLine: 1, endColumn: 27 } ],
            name: 'reports a stored bound callback that is never called'
        },
        {
            code:
                'it("title", function (done) { done = other; const finish = done.bind(null); run(() => { finish(); }); });',
            errors: [ { message, line: 1, column: 23, endLine: 1, endColumn: 27 } ],
            name: 'reports calling a bound function that replaced the callback'
        },
        {
            code: 'it("title", function (done) { function finish() { done(); } function finish() { } run(finish); });',
            errors: [ { message, line: 1, column: 23, endLine: 1, endColumn: 27 } ],
            name: 'reports a named function that is declared again'
        },
        {
            code: 'it("title", function (done) { const { name } = () => { done(); }; run(name); });',
            errors: [ { message, line: 1, column: 23, endLine: 1, endColumn: 27 } ],
            name: 'reports handing off a property of a function that completes'
        },
        {
            code: 'it("title", function (done) { const finish = () => { if (ready) { done(); } }; run(finish); ' +
                'run(finish); });',
            errors: [ { message, line: 1, column: 23, endLine: 1, endColumn: 27 } ],
            name: 'reports handing off a function twice that does not always complete'
        },
        {
            code: 'it("title", function (done) { const finish = () => { if (ready) { done(); } }; run(finish); });',
            errors: [ { message, line: 1, column: 23, endLine: 1, endColumn: 27 } ],
            name: 'reports a named function that does not always complete'
        },
        {
            code: 'it("title", function (done) { const finish = () => { done(); }; });',
            errors: [ { message, line: 1, column: 23, endLine: 1, endColumn: 27 } ],
            name: 'reports a named function that is never used'
        },
        {
            code: 'it("title", function (done) { let finish = () => { done(); }; finish = noop; run(finish); });',
            errors: [ { message, line: 1, column: 23, endLine: 1, endColumn: 27 } ],
            name: 'reports a named function that was replaced'
        },
        {
            code: 'it("title", function (done) { const finish = done; const next = () => { finish; }; run(next); });',
            errors: [ { message, line: 1, column: 23, endLine: 1, endColumn: 27 } ],
            name: 'reports a named function that does not call its alias'
        },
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
