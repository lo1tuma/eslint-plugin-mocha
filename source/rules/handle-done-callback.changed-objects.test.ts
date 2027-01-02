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
            code: createTest('const hooks = { start() { this.end(); } }; hooks.end = done; hooks.start();'),
            name: 'allows a method that calls an added callback'
        },
        {
            code: createTest(
                'const hooks = { start() { this.end(); }, end() {} }; hooks.end = () => { done(); }; hooks.start();'
            ),
            name: 'allows a method that calls a function that replaced another method'
        },
        {
            code: createTest('const hooks = { start() { hooks.end(); } }; hooks.end = done; hooks.start();'),
            name: 'allows a method that calls an added callback through the variable'
        },
        {
            code: createTest(
                'const hooks = { start() { this.end(); } }; hooks.end = done; hooks.count = 1; run(() => hooks.start());'
            ),
            name: 'allows a method in a nested function that calls an added callback'
        },
        {
            code: createTest('const hooks = { start() { run(this.end); } }; hooks.end = done; hooks.start();'),
            name: 'allows a method that passes on an added callback'
        },
        {
            code: createTest('const hooks = {}; hooks.end = done; const options = { hooks }; options.hooks.end();'),
            name: 'allows calling an added callback of a stored object'
        },
        {
            code: createTest(
                'const hooks = {}; hooks.end = done; const options = { hooks }; run(() => options.hooks.end());'
            ),
            name: 'allows calling an added callback of a stored object in a nested function'
        },
        {
            code: createTest('const hooks = {}; const options = { hooks }; hooks.end = done; options.hooks.end();'),
            name: 'allows calling a callback that was added after the object was stored'
        },
        {
            code: createTest(
                'class Stub { end = done; } const stub = new Stub(); stub.count = 1; run(() => { run(stub); });'
            ),
            name: 'allows passing an instance in a nested function after another property was added'
        },
        {
            code: createTest('const hooks = { [name()]: done }; hooks.count = 1; run(() => { run(hooks); });'),
            name: 'allows passing an object with a computed name in a nested function after another property was added'
        }
    ],
    invalid: [
        {
            code: createTest(
                'const hooks = { start() { this.end?.(); } }; hooks.start(); hooks.end = done; run(hooks.count);'
            ),
            name: 'reports a method that is only called before the callback is added'
        },
        {
            code: createTest('const hooks = { start() { this.end?.(); } }; hooks.start(); hooks.end = done;'),
            name: 'reports a method that is called before the callback is added'
        },
        {
            code: createTest(
                'const hooks = { start() { this.end?.(); } }; run(() => hooks.start()); hooks.end = done;'
            ),
            name: 'reports a method in a nested function when the callback is added later'
        },
        {
            code: createTest(
                'const hooks = { start() { this.end(); } }; hooks.end = done; hooks.end = other; hooks.start();'
            ),
            name: 'reports a method that calls an added callback that was replaced'
        },
        {
            code: createTest(
                'const hooks = { start() { this.end?.(); } }; if (ready) { hooks.end = done; } hooks.start();'
            ),
            name: 'reports a method that calls a callback that may be missing'
        },
        {
            code: createTest('const hooks = { start() { this.end(); } }; hooks.end = done; run(hooks.count);'),
            name: 'reports a method with an added callback that is never called'
        },
        {
            code: createTest(
                'const hooks = {}; hooks.end = done; const options = { hooks }; options.hooks.end = other; options.hooks.end();'
            ),
            name: 'reports calling a callback that was replaced through a stored object'
        },
        {
            code: createTest(
                'const hooks = {}; hooks.end = done; hooks.end = other; const options = { hooks }; options.hooks.end();'
            ),
            name: 'reports calling a replaced callback of a stored object'
        },
        {
            code: createTest('const hooks = { end: done }; hooks.end = other; run(() => { run(hooks); });'),
            name: 'reports passing an object in a nested function after its callback was replaced'
        },
        {
            code: createTest(
                'const hooks = { end: done }; if (ready) { hooks.end = other; } run(() => { run(hooks); });'
            ),
            name: 'reports passing an object in a nested function when its callback may be replaced'
        },
        {
            code: createTest('const hooks = { end: done }; hooks[name] = other; run(() => { run(hooks); });'),
            name: 'reports passing an object in a nested function after an unknown property was replaced'
        }
    ]
        .map(function (testCase) {
            return { ...testCase, errors: [ unhandledCallback ] };
        })
});
