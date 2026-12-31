import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { noAsyncInSyncTestsRule } from './no-async-in-sync-tests.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });
const messageId = 'unexpectedPromiseAsyncOperation';
const promiseFactoryNames = [ 'all', 'allSettled', 'any', 'race', 'try' ];

ruleTester.run('no-async-in-sync-tests', noAsyncInSyncTestsRule, {
    valid: [
        ...promiseFactoryNames.map(function (name) {
            return {
                code: `it("", () => { start().then(check); return Promise.${name}(tasks); });`,
                name: `allows returning the result of Promise.${name}()`
            };
        }),
        {
            code: 'it("", () => Promise.all([ first().then(check), second().then(check) ]));',
            name: 'allows returning combined promises from an arrow function'
        },
        {
            code: 'it("", () => { return wait(load().then(check)); });',
            name: 'allows returning a call that receives a promise'
        },
        {
            code: 'it("", () => { return wait([ , ready, load().then(check) ]); });',
            name: 'allows returning a call that receives a promise in an array'
        },
        {
            code: 'it("", () => { return wait(...[ load().then(check) ]); });',
            name: 'allows returning a call that receives a promise in a spread array'
        },
        {
            code: 'it("", () => { return expect(load().then(check)).to.be.fulfilled; });',
            name: 'allows returning an assertion about a promise'
        },
        {
            code: 'it("", () => { return expect(load().then(check)).to?.eventually.equal(5); });',
            name: 'allows returning a call of an assertion about a promise'
        },
        {
            code: 'it("", () => { let task; task = load().then(check); return task; });',
            name: 'allows returning a promise that was assigned before'
        },
        {
            code: 'it("", () => { let task = null; if (ready) { task = load().then(check); } return task; });',
            name: 'allows returning a promise that was assigned in a branch'
        },
        {
            code: 'it("", () => { let task; task = load().then(check); return wait(task); });',
            name: 'allows returning a call that receives an assigned promise'
        },
        {
            code: 'it("", () => { return wait({ timeout: 5, task: load().then(check) }); });',
            name: 'allows returning a call that receives a promise in an object'
        },
        {
            code: 'it("", () => { return wait({ ...{ task: load().then(check) } }); });',
            name: 'allows returning a call that receives a promise in a spread object'
        },
        {
            code: 'it("", () => { return wait({ tasks: [ load().then(check) ] }); });',
            name: 'allows returning a call that receives a promise in a nested array'
        },
        {
            code: 'it("", () => { return new Task(load().then(check)); });',
            name: 'allows returning an instance that receives a promise'
        },
        {
            code: 'it("", () => { return new Task(load().then(check)).start(); });',
            name: 'allows returning a method call of an instance that receives a promise'
        }
    ],
    invalid: [
        {
            code: 'it("", () => { Promise.all([ load().then(check) ]); });',
            errors: [ { messageId, line: 1, column: 30, endLine: 1, endColumn: 48, suggestions: [] } ],
            name: 'reports combined promises that are not returned'
        },
        {
            code: 'it("", () => { Promise.all(tasks).then(check); });',
            errors: [ {
                messageId,
                line: 1,
                column: 16,
                endLine: 1,
                endColumn: 46,
                suggestions: [ {
                    messageId: 'returnPromise',
                    output: 'it("", () => { return Promise.all(tasks).then(check); });'
                } ]
            } ],
            name: 'suggests returning a chain that starts with combined promises'
        },
        {
            code: 'it("", () => { return [ load().then(check) ]; });',
            errors: [ { messageId, line: 1, column: 25, endLine: 1, endColumn: 43, suggestions: [] } ],
            name: 'reports a promise in a returned array'
        },
        {
            code: 'it("", () => { return load().then(check).state; });',
            errors: [ { messageId, line: 1, column: 23, endLine: 1, endColumn: 41, suggestions: [] } ],
            name: 'reports a returned property of a promise'
        },
        {
            code: 'it("", () => { load().then(check); return wait([ , ready ]); });',
            errors: [ { messageId, line: 1, column: 16, endLine: 1, endColumn: 34, suggestions: [] } ],
            name: 'reports a promise when a call that receives other values in an array is returned'
        },
        {
            code: 'it("", () => { let task; task = load().then(check); return other; });',
            errors: [ { messageId, line: 1, column: 33, endLine: 1, endColumn: 51, suggestions: [] } ],
            name: 'reports an assigned promise when another value is returned'
        },
        {
            code: 'it("", () => { let task = 1, other = task; task = other; load().then(check); return task; });',
            errors: [ { messageId, line: 1, column: 58, endLine: 1, endColumn: 76, suggestions: [] } ],
            name: 'reports a promise when the returned variable only refers to itself'
        },
        {
            code: 'it("", () => { let count = 0; load().then(check); count++; return count; });',
            errors: [ { messageId, line: 1, column: 31, endLine: 1, endColumn: 49, suggestions: [] } ],
            name: 'reports a promise when a counter is returned'
        },
        {
            code: 'it("", () => { load().then(check); return wait({ task: other }); });',
            errors: [ { messageId, line: 1, column: 16, endLine: 1, endColumn: 34, suggestions: [] } ],
            name: 'reports a promise when a call that receives another value in an object is returned'
        },
        {
            code: 'it("", () => { load().then(check); return new Task(other); });',
            errors: [ { messageId, line: 1, column: 16, endLine: 1, endColumn: 34, suggestions: [] } ],
            name: 'reports a promise when an instance that receives another value is returned'
        }
    ]
});
