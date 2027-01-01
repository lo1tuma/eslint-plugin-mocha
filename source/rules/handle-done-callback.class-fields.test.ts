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
            code: createTest('class Stub { end = done; } const stub = new Stub(); stub.end();'),
            name: 'allows calling the callback in a field'
        },
        {
            code: createTest('class Stub { end = done; } new Stub().end();'),
            name: 'allows calling the callback in a field of a new instance'
        },
        {
            code: createTest('class Stub { end = done; } const stub = new Stub(); run(stub.end);'),
            name: 'allows passing the callback in a field'
        },
        {
            code: createTest('class Stub { end = done; } const stub = new Stub(); run(stub);'),
            name: 'allows passing an instance with the callback in a field'
        },
        {
            code: createTest('class Stub { end = done; } run(new Stub());'),
            name: 'allows passing a new instance with the callback in a field'
        },
        {
            code: createTest('class Stub { end = done; } run({ stub: new Stub() });'),
            name: 'allows passing an object with a new instance that has the callback in a field'
        },
        {
            code: createTest('class Stub { hooks = { end: done }; } run(new Stub());'),
            name: 'allows passing an instance with the callback in an object of a field'
        },
        {
            code: createTest('class Stub { end = done; } run(Stub);'),
            name: 'allows passing a class with the callback in a field'
        },
        {
            code: createTest('class Stub { start = other; end = done; } run(Stub);'),
            name: 'allows passing a class with the callback in one of its fields'
        },
        {
            code: createTest('class Stub { static end = done; } Stub.end();'),
            name: 'allows calling the callback in a static field'
        },
        {
            code: createTest('const Stub = class { static end = done; }; Stub.end();'),
            name: 'allows calling the callback in a static field of a class expression'
        },
        {
            code: createTest('class Parent { end = done; } class Child extends Parent {} new Child().end();'),
            name: 'allows calling the callback in an inherited field'
        },
        {
            code: createTest('class Stub { end = done; } let stub; stub = new Stub(); stub.end();'),
            name: 'allows calling the callback in a field of an instance that was assigned later'
        },
        {
            code: createTest('class Stub { end = done; start() { this.end(); } } new Stub().start();'),
            name: 'allows a method that calls the callback in a field'
        },
        {
            code: createTest('class Stub { end = this.end; } run(new Stub(), done);'),
            name: 'allows a field that refers to itself'
        }
    ],
    invalid: [
        {
            code: createTest('class Stub { end = done; } const stub = new Stub();'),
            name: 'reports an unused instance with the callback in a field'
        },
        {
            code: createTest('class Stub { end = done; } new Stub().start();'),
            name: 'reports calling another field'
        },
        {
            code: createTest('class Stub { end = other; } new Stub().end();'),
            name: 'reports calling a field with another function'
        },
        {
            code: createTest('class Stub { end = other; } run(new Stub());'),
            name: 'reports passing an instance with another function in a field'
        },
        {
            code: createTest('class Stub { end() { return done; } } new Stub().end();'),
            name: 'reports calling a method that returns the callback'
        },
        {
            code: createTest('class Stub { static end = done; } new Stub().end();'),
            name: 'reports calling a static field on an instance'
        },
        {
            code: createTest('class Stub { end = done; } Stub.end();'),
            name: 'reports calling a field on the class'
        },
        {
            code: createTest('class Stub { end = done; } const stub = new Stub(); stub.end = other; stub.end();'),
            name: 'reports calling a field after it was replaced'
        },
        {
            code: createTest('class Stub { end = done; } const stub = new Stub(); stub.end = other; run(stub);'),
            name: 'reports passing an instance after its field was replaced'
        },
        {
            code: createTest(
                'class Parent { end = done; } class Child extends Parent { end = other; } new Child().end();'
            ),
            name: 'reports calling a field that hides the field with the callback'
        }
    ]
        .map(function (testCase) {
            return { ...testCase, errors: [ unhandledCallback ] };
        })
});
