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
            code: createTest('class Stub extends Stream { _write() { done(); } } new Stub().write();'),
            name: 'allows calling an unknown method of a new instance'
        },
        {
            code: createTest(
                'class Stub extends Stream { _write() { done(); } } const stub = new Stub(); stub.write();'
            ),
            name: 'allows calling an unknown method of a stored instance'
        },
        {
            code: createTest(
                'class Stub extends Stream { _write() { done(); } } const stub = new Stub(); run(() => stub.write());'
            ),
            name: 'allows calling an unknown method of an instance in a nested function'
        },
        {
            code: createTest(
                'class Parent extends Stream {} class Stub extends Parent { _write() { done(); } } new Stub().write();'
            ),
            name: 'allows calling an unknown method when a parent class has an unknown parent class'
        },
        {
            code: createTest(
                'class Stub extends Stream { start() { this.write(); } _write() { done(); } } new Stub().start();'
            ),
            name: 'allows a method that calls an unknown method'
        },
        {
            code: createTest(
                'class Stub extends Stream { start() { super.start(); } _write() { done(); } } new Stub().start();'
            ),
            name: 'allows a method that calls an unknown method with super'
        },
        {
            code: createTest('class Stub extends Stream { static create() { done(); } } Stub.start();'),
            name: 'allows calling an unknown static method'
        },
        {
            code: createTest('class Stub extends streams.Writable { _write() { done(); } } new Stub().write();'),
            name: 'allows calling an unknown method when the parent class is a property'
        }
    ],
    invalid: [
        {
            code: createTest('class Stub extends Stream { _write() { done(); } } new Stub();'),
            name: 'reports an instance without a method call'
        },
        {
            code: createTest('class Stub extends Stream { _write() { other(); } } new Stub().write();'),
            name: 'reports calling an unknown method when no method completes'
        },
        {
            code: createTest('class Stub extends Stream { write() {} _write() { done(); } } new Stub().write();'),
            name: 'reports calling a known method that does not complete'
        },
        {
            code: createTest('class Stub extends Stream { start() { super.start(); } } new Stub().start();'),
            name: 'reports a method that only calls the unknown method it replaces'
        },
        {
            code: createTest('class Stub { _write() { done(); } } new Stub().write();'),
            name: 'reports calling an unknown method without a parent class'
        },
        {
            code: createTest('class Parent {} class Stub extends Parent { _write() { done(); } } new Stub().write();'),
            name: 'reports calling an unknown method when every parent class is known'
        },
        {
            code: createTest('class Stub extends Stream { _write() { done(); } } other.write();'),
            name: 'reports calling a method of another object'
        }
    ]
        .map(function (testCase) {
            return { ...testCase, errors: [ unhandledCallback ] };
        })
});
