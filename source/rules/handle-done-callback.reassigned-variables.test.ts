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
            code: createTest('let finish = () => { done(); }; finish = finish; finish();'),
            name: 'allows calling a function that was assigned to its own variable'
        },
        {
            code: createTest('let finish; finish = () => { done(); }; finish();'),
            name: 'allows calling a function that was assigned later'
        },
        {
            code: createTest('let finish; finish = () => { done(); }; run(finish);'),
            name: 'allows passing a function that was assigned later'
        },
        {
            code: createTest('let finish = other; finish = () => { done(); }; run(finish);'),
            name: 'allows passing a function that replaced another one'
        },
        {
            code: createTest('let finish; finish = () => { done(); }; finish(); finish = other;'),
            name: 'allows calling a function before it is replaced'
        },
        {
            code: createTest('let finish; finish = () => { done(); }; if (ready) { finish(); } else { done(); }'),
            name: 'allows calling a function that was assigned outside of the branch'
        },
        {
            code: createTest('let finish; finish = () => { done(); }; run(() => { finish(); });'),
            name: 'allows calling a function in a nested function when it never changes again'
        },
        {
            code: createTest('let hooks; hooks = { end: () => { done(); } }; run(hooks);'),
            name: 'allows passing an object that was assigned later'
        },
        {
            code: createTest('let hooks; hooks = { end: () => { done(); } }; hooks.end();'),
            name: 'allows calling a method of an object that was assigned later'
        },
        {
            code: createTest('let hooks; hooks = {}; hooks.end = () => { done(); }; run(hooks);'),
            name: 'allows passing an object that was assigned later and changed afterwards'
        },
        {
            code: createTest('let hooks = {}; hooks.end = () => { done(); }; run(hooks); hooks = null;'),
            name: 'allows passing an object before it is replaced'
        },
        {
            code: createTest('let hooks = { end: () => { done(); } }; run(hooks); hooks = null;'),
            name: 'allows passing an object with a function before it is replaced'
        },
        {
            code: createTest('let hooks; hooks = { nested: { end: done } }; run(hooks);'),
            name: 'allows passing an object with the nested callback that was assigned later'
        },
        {
            code: createTest('let hooks = {}; hooks.end = () => { done(); }; run(() => hooks.end()); hooks = null;'),
            name: 'allows a replaced object that is used in a nested function'
        },
        {
            code: createTest('let finish; run(() => { finish(); }); finish = () => { done(); };'),
            name: 'allows calling a function in a nested function before it is assigned'
        },
        {
            code: createTest('let finish; finish = done; run(() => { finish(); });'),
            name: 'allows calling the callback in a nested function through a variable that was assigned later'
        },
        {
            code: createTest('let finish; finish = done; finish = other; done();'),
            name: 'allows calling the callback after replacing the variable that held it'
        }
    ],
    invalid: [
        {
            code: createTest('let finish; finish = done; finish = other; run(() => { finish(); });'),
            name: 'reports calling a variable in a nested function when the callback was replaced'
        },
        {
            code: createTest('let finish; run(() => { finish(); });'),
            name: 'reports calling a variable in a nested function that is never assigned'
        },
        {
            code: createTest('let a = {}; if (x) { a = y; } if (z) { run(a); return; } a.end = () => { done(); };'),
            name: 'reports passing an object that may be replaced before a function is added'
        },
        {
            code: createTest('let finish; finish = () => { done(); }; if (ready) { finish = other; } finish();'),
            name: 'reports calling a function that was replaced on some paths'
        },
        {
            code: createTest('let finish; finish?.(); finish = done;'),
            name: 'reports calling a variable before the callback is assigned'
        },
        {
            code: createTest('for (let finish of list) { finish = () => { done(); }; }'),
            name: 'reports a function in a loop variable that is never called'
        },
        {
            code: createTest('if (ready) { finish = () => { done(); }; } finish();'),
            languageOptions: { globals: { finish: 'writable' } },
            name: 'reports calling a global function that was assigned on some paths only'
        },
        {
            code: createTest('let finish; finish = () => { done(); };'),
            name: 'reports a function that was assigned later and never called'
        },
        {
            code: createTest('let finish; finish = () => { done(); }; finish = other; finish();'),
            name: 'reports calling a function that replaced the completing one'
        },
        {
            code: createTest('let finish; finish(); finish = () => { done(); };'),
            name: 'reports calling a variable before the function is assigned'
        },
        {
            code: createTest('let finish; if (ready) { finish = () => { done(); }; } finish();'),
            name: 'reports calling a function that was assigned on some paths only'
        },
        {
            code: createTest('let finish; if (ready) finish = () => { done(); }; finish();'),
            name: 'reports calling a function that was assigned in a statement without braces'
        },
        {
            code: createTest('let finish; finish ??= () => { done(); }; finish();'),
            name: 'reports calling a function after a conditional assignment'
        },
        {
            code: createTest('let finish; [ finish ] = [ () => { done(); } ]; finish();'),
            name: 'reports calling a function that was assigned by destructuring'
        },
        {
            code: createTest('let finish; finish = () => { done(); }; finish = other; run(() => { finish(); });'),
            name: 'reports a replaced function that is called in a nested function'
        },
        {
            code: createTest('let hooks = {}; hooks.end = () => { done(); }; hooks = other; run(hooks);'),
            name: 'reports passing an object that replaced the changed one'
        },
        {
            code: createTest('let hooks = {}; hooks.end = () => { done(); }; hooks = {}; run(hooks);'),
            name: 'reports passing an empty object that replaced the changed one'
        },
        {
            code: createTest('function start(finish) { finish = () => { done(); }; finish(); }'),
            name: 'reports a function with a reassigned parameter that is never called'
        }
    ]
        .map(function (testCase) {
            return { ...testCase, errors: [ unhandledCallback ] };
        })
});
