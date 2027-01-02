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
            code: createTest('class Stub { start() { this.#end(); } #end() { done(); } } new Stub().start();'),
            name: 'allows a method that calls a private method'
        },
        {
            code: createTest('class Stub { static start() { this.#end(); } static #end() { done(); } } Stub.start();'),
            name: 'allows a static method that calls a private static method'
        },
        {
            code: createTest('class Stub { end() { done(); } } const stub = new Stub(); stub.end();'),
            name: 'allows calling a method that completes'
        },
        {
            code: createTest('class Stub { end() { done(); } } const stub = new Stub(); run(stub.end);'),
            name: 'allows passing a method that completes'
        },
        {
            code: createTest('class Stub { end() { done(); } } const stub = new Stub(); run(stub);'),
            name: 'allows passing an instance with a method that completes'
        },
        {
            code: createTest('class Stub { end() { done(); } } run({ stub: new Stub() });'),
            name: 'allows passing an object with a new instance'
        },
        {
            code: createTest('class Stub { end() { done(); } } new Stub().end();'),
            name: 'allows calling a method of a new instance'
        },
        {
            code: createTest('const Stub = class { end() { done(); } }; new Stub().end();'),
            name: 'allows calling a method of a stored class expression'
        },
        {
            code: createTest('new (class { end() { done(); } })().end();'),
            name: 'allows calling a method of an inline class expression'
        },
        {
            code: createTest('class Stub { end = () => { done(); }; } const stub = new Stub(); stub.end();'),
            name: 'allows calling a function in a field'
        },
        {
            code: createTest('class Stub { hooks = { end: () => { done(); } }; } run(new Stub());'),
            name: 'allows passing an instance with an object in a field'
        },
        {
            code: createTest('class Stub { name; end() { done(); } } run(new Stub());'),
            name: 'allows passing an instance with an empty field'
        },
        {
            code: createTest('class Stub { static end() { done(); } } Stub.end();'),
            name: 'allows calling a static method that completes'
        },
        {
            code: createTest('class Stub { end() { done(); } } run(Stub);'),
            name: 'allows passing a class with a method that completes'
        },
        {
            code: createTest('run(class { static end() { done(); } });'),
            name: 'allows passing a class with a static method that completes'
        },
        {
            code: createTest('class Stub { constructor() { done(); } } new Stub();'),
            name: 'allows creating an instance when the constructor completes'
        }
    ],
    invalid: [
        {
            code: createTest('class Stub { start() { this.end(); } #end() { done(); } end() {} } new Stub().start();'),
            name: 'reports calling a public method with the name of the completing private method'
        },
        {
            code: createTest('class Stub { end() { done(); } }'),
            name: 'reports an unused class with a method that completes'
        },
        {
            code: createTest('class Stub { end() { done(); } } const stub = new Stub();'),
            name: 'reports an unused instance with a method that completes'
        },
        {
            code: createTest('class Stub { end() { done(); } start() {} } new Stub().start();'),
            name: 'reports calling another method'
        },
        {
            code: createTest('class Stub { end() { if (ready) { done(); } } } new Stub().end();'),
            name: 'reports calling a method that completes on some paths only'
        },
        {
            code: createTest('class Stub { get end() { done(); } } run(new Stub().end);'),
            name: 'reports passing the result of a getter'
        },
        {
            code: createTest('class Stub { static end() { done(); } } new Stub().end();'),
            name: 'reports calling a static method on an instance'
        },
        {
            code: createTest('class Stub { static end() { done(); } } run(new Stub());'),
            name: 'reports passing an instance when only a static method completes'
        },
        {
            code: createTest('class Stub { end() { done(); } } Stub.end();'),
            name: 'reports calling a method on the class'
        },
        {
            code: createTest('class Stub { constructor() { done(); } } run(Stub.name);'),
            name: 'reports a constructor that is never called'
        },
        {
            code: createTest('class Stub { constructor() { if (ready) { done(); } } } new Stub();'),
            name: 'reports a constructor that completes on some paths only'
        },
        {
            code: createTest('class Stub { static { start(); } end() { done(); } } Stub.start();'),
            name: 'reports calling an unknown method of a class with a static block'
        },
        {
            code: createTest('new Unknown().end();'),
            name: 'reports calling a method of an unknown class'
        }
    ]
        .map(function (testCase) {
            return { ...testCase, errors: [ unhandledCallback ] };
        })
});
