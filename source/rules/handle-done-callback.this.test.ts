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
            code: createTest('const stub = { start() { this.end(); }, end() { done(); } }; stub.start();'),
            name: 'allows a method of an object that calls another method'
        },
        {
            code: createTest('const stub = { start() { this.end(); }, end: done }; stub.start();'),
            name: 'allows a method of an object that calls the callback'
        },
        {
            code: createTest('const stub = { start() { run(() => this.end()); }, end() { done(); } }; stub.start();'),
            name: 'allows a nested function that calls another method of the object'
        },
        {
            code: createTest('const stub = { start() { run(this); }, end() { done(); } }; stub.start();'),
            name: 'allows a method that passes its object'
        },
        {
            code: createTest('const stub = { start() { run(this); }, end: done }; stub.start();'),
            name: 'allows a method that passes its object with the callback'
        },
        {
            code: createTest('const stub = { start() { this.end(); } }; stub.end = () => { done(); }; stub.start();'),
            name: 'allows a method that calls a function that was added to the object'
        },
        {
            code: createTest('run({ start() { this.end(); }, end() { done(); } });'),
            name: 'allows a method of a passed object that calls another method'
        },
        {
            code: createTest(
                'class Parent { start() { this.end(); } } class Child extends Parent { end() { done(); } } new Child().start();'
            ),
            name: 'allows a method that calls a method of a child class'
        },
        {
            code: createTest(
                'const Parent = class { start() { this.end(); } }; class Child extends Parent { end() { done(); } } new Child().start();'
            ),
            name: 'allows a method of a class expression that calls a method of a child class'
        },
        {
            code: createTest(
                'class Parent { start() { this.end(); } } class Child extends Parent {} class Last extends Child { end() { done(); } } new Last().start();'
            ),
            name: 'allows a method that calls a method of a child of a child class'
        },
        {
            code: createTest(
                'class Parent { start() { this.end(); } end() {} } class Child extends Parent { end() { done(); } } new Child().start();'
            ),
            name: 'allows a method that calls a method that the child class replaces'
        },
        {
            code: createTest(
                'class Parent { start() { this.end(); } } class Child extends Parent { end = done; } new Child().start();'
            ),
            name: 'allows a method that calls the callback in a field of a child class'
        },
        {
            code: createTest(
                'class Parent { end = done; start() { this.end(); } } class Child extends Parent { end = other; } new Parent().start();'
            ),
            name: 'allows a method that calls the callback in its own field'
        },
        {
            code: createTest(
                'class Parent { static start() { this.end(); } } class Child extends Parent { static end() { done(); } } Child.start();'
            ),
            name: 'allows a static method that calls a static method of a child class'
        },
        {
            code: createTest(
                'class Parent { constructor() { run(this); } } class Child extends Parent { end() { done(); } } new Child();'
            ),
            name: 'allows a constructor that passes an instance of a child class'
        },
        {
            code: createTest('class Stub { end = this.end.bind(this); end() { done(); } } new Stub().end();'),
            name: 'allows a field with a bound method of the same name'
        },
        {
            code: createTest(
                'class Parent { end() { done(); } } class Child extends Parent { end = this.end; } new Child().end();'
            ),
            name: 'allows a field with the inherited method of the same name'
        },
        {
            code: createTest(
                'class Stub { end(count) { if (count > 0) { this.end(count - 1); } else { done(); } } } new Stub().end(1);'
            ),
            name: 'allows a method that calls itself until it completes'
        }
    ],
    invalid: [
        {
            code: createTest('const stub = { start() { this.end(); }, end() {} }; stub.start();'),
            name: 'reports a method of an object that calls a method that does not complete'
        },
        {
            code: createTest('const stub = { start() { this.stop(); }, end() { done(); } }; stub.start();'),
            name: 'reports a method of an object that calls an unknown method'
        },
        {
            code: createTest(
                'const stub = { start() { (function () { this.end(); })(); }, end() { done(); } }; stub.start();'
            ),
            name: 'reports calling a method on another object in a nested function'
        },
        {
            code: createTest('const stub = { start() { this.end(); }, end: done }; stub.end = other; stub.start();'),
            name: 'reports a method that calls a replaced callback'
        },
        {
            code: createTest(
                'const stub = { start() { this.end(); }, end() { done(); } }; stub.end = () => {}; stub.start();'
            ),
            name: 'reports a method that calls a replaced method'
        },
        {
            code: createTest('const stub = { start: () => { this.end(); }, end() { done(); } }; stub.start();'),
            name: 'reports an arrow function that calls a method on another object'
        },
        {
            code: createTest(
                'class Parent { start() { this.end(); } } class Child extends Parent { stop() { done(); } } new Child().start();'
            ),
            name: 'reports a method that calls an unknown method of a child class'
        },
        {
            code: createTest(
                'class Parent { start() { this.end(); } } class Child extends Parent { static end() { done(); } } new Child().start();'
            ),
            name: 'reports a method that calls a static method of a child class'
        },
        {
            code: createTest(
                'class Parent { start() { this.end(); } } class Other { end() { done(); } } new Parent().start();'
            ),
            name: 'reports a method that calls a method of an unrelated class'
        },
        {
            code: createTest(
                'class Parent { start() { this.end(); } } const Other = wrap(Parent); class Child extends Other { end() { done(); } } new Parent().start();'
            ),
            name: 'reports a method that calls a method of a class that extends the result of a function'
        },
        {
            code: createTest(
                'class Parent { end() { done(); } } class Child extends Parent { end() { this.end(); } } new Child().end();'
            ),
            name: 'reports a method that only calls itself'
        },
        {
            code: createTest('class Stub { stop = this.end.bind(this); end() { done(); } } new Stub();'),
            name: 'reports a bound method that is not called'
        }
    ]
        .map(function (testCase) {
            return { ...testCase, errors: [ unhandledCallback ] };
        })
});
