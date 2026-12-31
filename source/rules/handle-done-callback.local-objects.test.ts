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
            code: createTest('const stub = { end() { done(); } }; stub.end();'),
            name: 'allows calling a method that completes'
        },
        {
            code: createTest('const stub = { end: () => { done(); } }; run(stub["end"]);'),
            name: 'allows passing a method that completes'
        },
        {
            code: createTest('const stub = { end() { done(); } }; stub.end.call(null);'),
            name: 'allows calling a method that completes with another context'
        },
        {
            code: createTest('const stub = { hooks: { end() { done(); } } }; stub.hooks.end();'),
            name: 'allows calling a method that completes in a nested object'
        },
        {
            code: createTest('const stub = {}; stub.end = () => { done(); }; stub.end();'),
            name: 'allows calling a function that completes after adding it to an object'
        },
        {
            code: createTest('const stub = {}; stub.end = () => { done(); }; run(stub);'),
            name: 'allows passing an object after adding a function that completes'
        },
        {
            code: createTest('const stub = { end() { done(); } }; stub.end = spy(stub.end); run(stub);'),
            name: 'allows passing an object with a replaced function that completes'
        },
        {
            code: createTest('run({ end: first ? done : () => { done(); } });'),
            name: 'allows a completing value in every branch of a condition in an object'
        },
        {
            code: createTest('run([ ...(first ? [ done ] : [ () => { done(); } ]) ]);'),
            name: 'allows a completing value in every branch of a condition in a spread array'
        },
        {
            code: createTest('request.handlers = { end: first ? done : () => { done(); } };'),
            name: 'allows assigning an object with a completing value in every branch of a condition'
        },
        {
            code: createTest('const stub = []; stub.end = () => { done(); }; stub.end();'),
            name: 'allows calling a function that completes after adding it to an array'
        },
        {
            code: createTest('const stub = { ...other, end() { done(); } }; stub.end();'),
            name: 'allows calling a method that completes next to spread properties'
        },
        {
            code: createTest('const stub = {}; stub.start = other; stub.end = () => { done(); }; stub.end();'),
            name: 'allows calling a function that completes after adding several functions'
        },
        {
            code: createTest('const stub = { end() { done(); } }; let last; last = stub.end; run(stub);'),
            name: 'allows passing an object after reading its method'
        },
        {
            code: createTest('function stub() {} stub.end = () => { done(); }; run(stub);'),
            name: 'allows passing a function after adding a function that completes'
        },
        {
            code: createTest('arguments.end = () => { done(); }; run(arguments);'),
            name: 'allows passing the arguments after adding a function that completes'
        }
    ],
    invalid: [
        {
            code: createTest('const stub = { end() { done(); } };'),
            name: 'reports an unused object with a method that completes'
        },
        {
            code: createTest('const stub = { end() { done(); }, start() {} }; stub.start();'),
            name: 'reports calling another method'
        },
        {
            code: createTest('const stub = { end() { if (ready) { done(); } } }; stub.end();'),
            name: 'reports calling a method that completes on some paths only'
        },
        {
            code: createTest('const stub = { get end() { done(); } }; run(stub.end);'),
            name: 'reports passing the result of a getter'
        },
        {
            code: createTest('const stub = { end() { done(); } }; stub.end = other; stub.end();'),
            name: 'reports calling a method that was replaced'
        },
        {
            code: createTest('const stub = {}; if (ready) { stub.end = () => { done(); }; } run(stub);'),
            name: 'reports passing an object with a function that was added on some paths only'
        },
        {
            code: createTest('const stub = {}; stub.end ??= () => { done(); }; run(stub);'),
            name: 'reports passing an object after a conditional assignment'
        },
        {
            code: createTest('const stub = {}; stub.end = () => { done(); };'),
            name: 'reports adding a function that completes to an unused object'
        },
        {
            code: createTest('let stub = { end() { done(); } }; stub = other; stub.end();'),
            name: 'reports calling a method of a replaced object'
        },
        {
            code: createTest('const stub = { ...{ end() { done(); } } }; stub.start();'),
            name: 'reports calling an unknown method of an object with spread properties'
        },
        {
            code: createTest('create().end();'),
            name: 'reports calling a method of an unknown object'
        },
        {
            code: createTest('run({ end: ready ? done : other });'),
            name: 'reports a condition in an object with a branch that does not complete'
        },
        {
            code: createTest('run({ [ready ? done : done]: other });'),
            name: 'reports a condition in a property name'
        },
        {
            code: createTest('const stub = { end: ready ? done : done };'),
            name: 'reports a condition in an unused object'
        },
        {
            code: createTest('const stub = { end() { done(); } }; stub.start();'),
            name: 'reports calling a missing method'
        },
        {
            code: createTest('const stub = {}; stub.end = () => { done(); }; stub.start();'),
            name: 'reports calling another function than the added one'
        },
        {
            code: createTest('const stub = { [first]: () => { done(); } }; stub[second]();'),
            name: 'reports calling a method with an unknown name'
        },
        {
            code: createTest('const stub = { end() { done(); } }; stub.hooks.end();'),
            name: 'reports calling a method of a missing object'
        },
        {
            code: createTest('const stub = {}; if (ready) stub.end = () => { done(); }; run(stub);'),
            name: 'reports passing an object with a function that was added in a statement without braces'
        },
        {
            code: createTest('const list = {}; const stub = {}; list[stub] = () => { done(); }; run(stub);'),
            name: 'reports passing an object that is only used as a property name'
        }
    ]
        .map(function (testCase) {
            return { ...testCase, errors: [ unhandledCallback ] };
        })
});
