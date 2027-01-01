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
            code: createTest('run({ hooks: { end: done } });'),
            name: 'allows passing the callback in a nested object'
        },
        {
            code: createTest('run({ hooks: { [name]: done } });'),
            name: 'allows passing the callback in a nested property with an unknown name'
        },
        {
            code: createTest('const hooks = { [name]: done }; run(hooks);'),
            name: 'allows passing a stored object with the callback in a property with an unknown name'
        },
        {
            code: createTest('class Stub { [name] = done; } run(new Stub());'),
            name: 'allows passing an instance with the callback in a field with an unknown name'
        },
        {
            code: createTest('run({ hooks: [ , done ] });'),
            name: 'allows passing the callback in an array of an object'
        },
        {
            code: createTest('run([ { end: done } ]);'),
            name: 'allows passing the callback in an object of an array'
        },
        {
            code: createTest('run({ ...{ end: done } });'),
            name: 'allows passing the callback in a spread object'
        },
        {
            code: createTest('request.handlers = { load: { end: done } };'),
            name: 'allows assigning the callback in a nested object to another object'
        },
        {
            code: createTest('const hooks = { end: done }; run({ hooks });'),
            name: 'allows passing a stored object with the callback in another object'
        },
        {
            code: createTest('const options = { hooks: { end: done } }; run(options);'),
            name: 'allows passing a stored object with the callback in a nested object'
        },
        {
            code: createTest('const hooks = { end: done }; const options = { hooks }; run(options);'),
            name: 'allows passing a stored object that contains another stored object with the callback'
        }
    ],
    invalid: [
        {
            code: createTest('run({ hooks: { end: other } });'),
            name: 'reports passing another value in a nested object'
        },
        {
            code: createTest('run({ hooks: { [done]: other } });'),
            name: 'reports using the callback as a property name of a nested object'
        },
        {
            code: createTest('const options = { hooks: { end: done } };'),
            name: 'reports storing the callback in a nested object of an unused object'
        },
        {
            code: createTest('const hooks = { end: done }; hooks.end = other; run({ hooks });'),
            name: 'reports passing a stored object after its callback was replaced'
        },
        {
            code: createTest('let options = { hooks: { end: done } }; options = {}; run(options);'),
            name: 'reports passing a variable after its object was replaced'
        },
        {
            code: createTest('run(missing);'),
            name: 'reports passing an unknown value'
        },
        {
            code: createTest('var first = { second }; var second = { first }; run(first);'),
            name: 'reports objects that contain each other'
        }
    ]
        .map(function (testCase) {
            return { ...testCase, errors: [ unhandledCallback ] };
        })
});
