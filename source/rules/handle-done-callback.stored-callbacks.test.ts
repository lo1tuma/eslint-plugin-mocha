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
            code: createTest('const callbacks = [ done ]; run(() => { run(callbacks); });'),
            name: 'allows passing an array with the callback in a nested function'
        },
        {
            code: createTest('const hooks = { end: done }; hooks.count = 1; run(() => { run(hooks); });'),
            name: 'allows passing an object in a nested function after another property was added'
        },
        {
            code: createTest('const hooks = { end: done }; run(() => hooks.end());'),
            name: 'allows calling the callback of an object in a nested function'
        },
        {
            code: createTest('const hooks = { end: done }; run(() => { run(hooks); });'),
            name: 'allows passing an object with the callback in a nested function'
        },
        {
            code: createTest('let hooks; hooks = { end: done }; run(() => hooks.end());'),
            name: 'allows calling the callback of an object that was assigned later in a nested function'
        },
        {
            code: createTest('const hooks = { end: done }; hooks.end(); hooks.end = other;'),
            name: 'allows calling the callback before it is replaced'
        },
        {
            code: createTest('class Stub { static end = done; } Stub.end(); Stub.end = other;'),
            name: 'allows calling the callback in a static field before it is replaced'
        },
        {
            code: createTest('const hooks = { end: done }; run(typeof hooks.end, () => hooks.end());'),
            name: 'allows calling the callback in a nested function after checking its type'
        },
        {
            code: createTest('const hooks = { end: done }; hooks.count = 1; run(() => hooks.end());'),
            name: 'allows calling the callback in a nested function after another property was replaced'
        },
        {
            code: createTest('const hooks = { end: done }; run(() => hooks.end.call(null));'),
            name: 'allows calling the callback of an object with another receiver in a nested function'
        },
        {
            code: createTest('const options = { hooks: { end: done } }; run(() => options.hooks.end());'),
            name: 'allows calling the callback of a nested object in a nested function'
        },
        {
            code: createTest('const hooks = { end: done }; const options = { hooks }; options.hooks.end();'),
            name: 'allows calling the callback of a stored object in another object'
        },
        {
            code: createTest('const hooks = { [name]: done }; hooks[name]();'),
            name: 'allows calling the callback of a property with an unknown name'
        },
        {
            code: createTest('class Stub { end = done; } const stub = new Stub(); run(() => stub.end());'),
            name: 'allows calling the callback in a field in a nested function'
        },
        {
            code: createTest('class Stub { static end = done; } run(() => Stub.end());'),
            name: 'allows calling the callback in a static field in a nested function'
        },
        {
            code: createTest('({ end: done }).end();'),
            name: 'allows calling the callback of an object that is not stored'
        },
        {
            code: createTest('({ end: other, end: done }).end();'),
            name: 'allows calling the last of two properties with the same name'
        },
        {
            code: createTest('({ ...hooks, end: done }).end();'),
            name: 'allows calling the callback after a spread object'
        }
    ],
    invalid: [
        {
            code: createTest('const hooks = { end: done }; run(() => hooks.start());'),
            name: 'reports calling another property in a nested function'
        },
        {
            code: createTest('const hooks = { end: other }; run(() => hooks.end());'),
            name: 'reports calling another function of an object in a nested function'
        },
        {
            code: createTest('const hooks = { end: done }; hooks.end = other; run(() => hooks.end());'),
            name: 'reports calling a replaced callback in a nested function'
        },
        {
            code: createTest('const hooks = { end: done }; if (ready) { hooks.end = other; } hooks.end();'),
            name: 'reports calling a callback that may be replaced'
        },
        {
            code: createTest('const hooks = { end: done }; delete hooks.end; run(() => hooks.end());'),
            name: 'reports calling a deleted callback in a nested function'
        },
        {
            code: createTest('const hooks = { end: done }; hooks[name] = other; run(() => hooks.end());'),
            name: 'reports calling a callback in a nested function after an unknown property was replaced'
        },
        {
            code: createTest('const hooks = { end: done }; hooks.end++; run(() => hooks.end());'),
            name: 'reports calling an updated callback in a nested function'
        },
        {
            code: createTest(
                'const options = { hooks: { end: done } }; options.hooks.end = other; run(() => options.hooks.end());'
            ),
            name: 'reports calling a replaced callback of a nested object in a nested function'
        },
        {
            code: createTest(
                'const hooks = { end: done }; const other = hooks; other.end = null; run(() => hooks.end());'
            ),
            name: 'reports calling a callback that was replaced through another variable'
        },
        {
            code: createTest(
                'const hooks = { end: done }; let other; other = hooks; other.end = null; run(() => hooks.end());'
            ),
            name: 'reports calling a callback that was replaced through a variable that was assigned later'
        },
        {
            code: createTest('let callback = other; const hooks = { end: callback }; callback = done; hooks.end();'),
            name: 'reports calling the value of a variable before it got the callback'
        },
        {
            code: createTest('let first = other; const second = first; first = done; second();'),
            name: 'reports calling a variable with the value of another variable before it got the callback'
        },
        {
            code: createTest('({ end: done, end: other }).end();'),
            name: 'reports calling the property that hides the callback'
        },
        {
            code: createTest('({ end: done }).start();'),
            name: 'reports calling another property of an object that is not stored'
        }
    ]
        .map(function (testCase) {
            return { ...testCase, errors: [ unhandledCallback ] };
        })
});
