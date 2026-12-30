import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { handleDoneCallbackRule } from './handle-done-callback.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });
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
        { code: createTest('new Task(done);'), name: 'allows passing the callback to a constructor' },
        {
            code: createTest('new Task(() => { done(); });'),
            name: 'allows passing a function that completes to a constructor'
        },
        {
            code: createTest('new Task(once(() => { done(); }));'),
            name: 'allows passing a wrapped function that completes to a constructor'
        },
        {
            code: createTest('request.onload = done; request.send();'),
            name: 'allows assigning the callback to an event handler'
        },
        {
            code: createTest('const request = new Request(); request.onload = () => { done(); }; request.send();'),
            name: 'allows assigning a function that completes to an event handler'
        },
        {
            code: createTest('run(function () { done(); }.bind(this));'),
            name: 'allows binding a function that completes'
        },
        {
            code: createTest('(function () { done(); }).call(this);'),
            name: 'allows calling a function that completes with another context'
        },
        {
            code: createTest('run([ , () => { done(); } ]);'),
            name: 'allows passing a function that completes in an array with a hole'
        },
        {
            code: createTest('const options = { callback() { done(); } }; run(options);'),
            name: 'allows passing a function that completes in stored options'
        },
        {
            code: createTest('const finish = () => { done(); }; run(first ? done : second ? finish : done);'),
            name: 'allows passing a completing value in every branch of a condition'
        },
        {
            code: createTest('new Task(first ? done : () => { done(); });'),
            name: 'allows passing a completing value to a constructor in every branch of a condition'
        },
        {
            code: createTest('request.onload = first ? done : () => { done(); };'),
            name: 'allows assigning a completing value in every branch of a condition'
        },
        {
            code: createTest('const finish = () => { done(); }; const last = finish; run(last);'),
            name: 'allows passing a function that completes through another name'
        }
    ],
    invalid: [
        { name: 'reports passing another value to a constructor', code: createTest('new Task(other);') },
        {
            name: 'reports passing a function that does not complete to a constructor',
            code: createTest('new Task(() => { work(); });')
        },
        {
            name: 'reports assigning a function that does not complete to an event handler',
            code: createTest('request.onload = () => { work(); };')
        },
        {
            name: 'reports adding the callback to a property',
            code: createTest('request.onload += done;')
        },
        {
            name: 'reports storing the callback in an unused local object',
            code: createTest('const callbacks = {}; callbacks.finish = done;')
        },
        {
            name: 'reports storing the callback in an unused local array',
            code: createTest('const callbacks = []; callbacks[0] = done;')
        },
        {
            name: 'reports storing the callback in a nested object of an unused local object',
            code: createTest('const callbacks = { nested: {} }; callbacks.nested.finish = done;')
        },
        {
            name: 'reports storing the callback in an unused variable',
            code: createTest('let next; next = done;')
        },
        {
            name: 'reports a condition with a branch that does not complete',
            code: createTest('run(ready ? done : other);')
        },
        {
            name: 'reports a condition that only tests the callback',
            code: createTest('run(done ? first : second);')
        },
        {
            name: 'reports a condition whose value is not used',
            code: createTest('ready ? done : done;')
        },
        {
            name: 'reports names that refer to each other',
            code: createTest('var first = second; var second = first; run(first);')
        },
        {
            name: 'reports a handled exception while handing off a function that completes',
            code: createTest('try { run(() => { done(); }); } catch { log(); }')
        },
        {
            name: 'reports calling another method of a function that completes',
            code: createTest('(function () { done(); }).toString();')
        }
    ]
        .map(function (testCase) {
            return { ...testCase, errors: [ unhandledCallback ] };
        })
});
