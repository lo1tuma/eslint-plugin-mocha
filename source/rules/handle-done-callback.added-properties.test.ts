import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { handleDoneCallbackRule } from './handle-done-callback.ts';

const ruleTester = new RuleTester();
const unhandledCallback = {
    message: 'Expected "done" callback to be handled.',
    line: 1,
    column: 23,
    endLine: 1,
    endColumn: 27
};

function createTest(statements: string): string {
    return `it("title", function (done) { ${statements} });`;
}

ruleTester.run('handle-done-callback', handleDoneCallbackRule, {
    valid: [
        {
            code: createTest('const stub = { end() { done(); } }; stub.end = stub.end; stub.end();'),
            name: 'allows calling a method after it was replaced with itself'
        },
        {
            code: createTest(
                'const stub = {}; stub.start = other; run(() => stub.end()); stub.end = () => { done(); };'
            ),
            name: 'allows calling a function in a nested function before it is added'
        },
        {
            code: createTest('const hooks = {}; hooks.nested = { end: done }; run(() => { run(hooks); });'),
            name: 'allows passing an object with an added object in a nested function'
        },
        {
            code: createTest('const hooks = {}; hooks.start = other; hooks.end = done; run(() => hooks.end());'),
            name: 'allows calling an added callback in a nested function when another function was added first'
        },
        {
            code: createTest('const hooks = {}; hooks.end = done; run(() => hooks.end());'),
            name: 'allows calling an added callback in a nested function'
        },
        {
            code: createTest('const hooks = { end: other }; hooks.end = done; run(() => hooks.end());'),
            name: 'allows calling a callback that replaced another function in a nested function'
        },
        {
            code: createTest('const hooks = {}; hooks.end = done; run(() => { run(hooks); });'),
            name: 'allows passing an object with an added callback in a nested function'
        },
        {
            code: createTest('const options = {}; options.hooks = { end: done }; run(() => options.hooks.end());'),
            name: 'allows calling the callback of an added object in a nested function'
        },
        {
            code: createTest('class Stub {} const stub = new Stub(); stub.end = done; run(() => stub.end());'),
            name: 'allows calling a callback that was added to an instance in a nested function'
        },
        {
            code: createTest('const stub = { end() {} }; stub.end = () => { done(); }; stub.end();'),
            name: 'allows calling a function that replaced a method'
        },
        {
            code: createTest('const stub = { end() {} }; stub.end = () => { done(); }; run(() => stub.end());'),
            name: 'allows calling a function that replaced a method in a nested function'
        },
        {
            code: createTest('const stub = { end() { done(); } }; stub.end(); stub.end = other;'),
            name: 'allows calling a method before it is replaced'
        },
        {
            code: createTest('const stub = {}; stub.end = other; stub.end = () => { done(); }; stub.end();'),
            name: 'allows calling the last of two added functions'
        },
        {
            code: createTest('const stub = { end() {}, end() { done(); } }; stub.end();'),
            name: 'allows calling the last of two methods with the same name'
        },
        {
            code: createTest('const stub = { end() { done(); } }; stub.end = wrap(stub.end);'),
            name: 'allows passing a method to a function that replaces it'
        }
    ],
    invalid: [
        {
            code: createTest(
                'const stub = {}; stub.start = () => { done(); }; if (ready) { stub.end = other; } stub.end?.();'
            ),
            name: 'reports calling a function that may be missing when another one completes'
        },
        {
            code: createTest('const stub = {}; stub.end?.(); stub.end = () => { done(); };'),
            name: 'reports calling a function before it is added'
        },
        {
            code: createTest('const hooks = {}; hooks[name] = done; run(() => hooks.end());'),
            name: 'reports calling a callback in a nested function that was added under an unknown name'
        },
        {
            code: createTest(
                'const stub = { end() {} }; stub.end = () => { done(); }; if (ready) { stub.end = other; } stub.end();'
            ),
            name: 'reports calling a function that may be replaced'
        },
        {
            code: createTest(
                'const stub = { end() {} }; stub.end = () => { done(); }; const alias = stub; alias.end = other; stub.end();'
            ),
            name: 'reports calling a function that was replaced through another variable'
        },
        {
            code: createTest('const stub = { end() {} }; run(() => stub.end()); stub.end = () => { done(); };'),
            name: 'reports calling a method in a nested function when the completing one is added later'
        },
        {
            code: createTest('const hooks = {}; hooks.end = done; hooks[name] = other; run(() => hooks.end());'),
            name: 'reports calling a callback in a nested function after an unknown property was replaced'
        },
        {
            code: createTest('const hooks = {}; hooks.end = other; run(() => hooks.end());'),
            name: 'reports calling another added function in a nested function'
        },
        {
            code: createTest('const hooks = {}; hooks.end = done; hooks.end = other; run(() => hooks.end());'),
            name: 'reports calling a replaced callback in a nested function'
        },
        {
            code: createTest('const hooks = {}; hooks.end = done; run(() => hooks.end()); hooks.end = other;'),
            name: 'reports calling a callback in a nested function when it is replaced later'
        },
        {
            code: createTest('const hooks = {}; if (ready) { hooks.end = done; } run(() => hooks.end());'),
            name: 'reports calling a callback in a nested function that may be missing'
        },
        {
            code: createTest(
                'const hooks = {}; hooks.end = done; if (ready) { hooks.end = other; } run(() => hooks.end());'
            ),
            name: 'reports calling a callback in a nested function that may be replaced'
        },
        {
            code: createTest('const hooks = {}; hooks.end = done; hooks.end = other; run(() => { run(hooks); });'),
            name: 'reports passing an object in a nested function after its callback was replaced'
        },
        {
            code: createTest('const hooks = {}; hooks.end(); hooks.end = done;'),
            name: 'reports calling a callback before it is added'
        },
        {
            code: createTest('const stub = { end() { done(); } }; stub.end = () => {}; stub.end();'),
            name: 'reports calling a function that replaced the completing method'
        },
        {
            code: createTest('const stub = { end() { done(); } }; run(() => stub.end()); stub.end = other;'),
            name: 'reports calling a method in a nested function when it is replaced later'
        },
        {
            code: createTest('const stub = { end() { done(); }, end() {} }; stub.end();'),
            name: 'reports calling the method that hides the completing one'
        }
    ]
        .map(function (testCase) {
            return { ...testCase, errors: [ unhandledCallback ] };
        })
});
