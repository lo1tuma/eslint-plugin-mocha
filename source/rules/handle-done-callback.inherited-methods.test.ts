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

function createInheritanceTest(parentMembers: string, childMembers: string, statement: string): string {
    const parent = `class Parent { ${parentMembers} }`;
    return createTest(`${parent} class Child extends Parent { ${childMembers} } ${statement}`);
}

ruleTester.run('handle-done-callback', handleDoneCallbackRule, {
    valid: [
        {
            code: createInheritanceTest('end() { done(); }', '', 'new Child().end();'),
            name: 'allows calling an inherited method'
        },
        {
            code: createInheritanceTest('end() { done(); }', '', 'run(new Child());'),
            name: 'allows passing an instance with an inherited method'
        },
        {
            code: createInheritanceTest('end() { done(); }', '', 'run(Child);'),
            name: 'allows passing a class with an inherited method'
        },
        {
            code: createTest(
                'class Top { end() { done(); } } class Parent extends Top {} class Child extends Parent {} new Child().end();'
            ),
            name: 'allows calling a method of the parent of the parent'
        },
        {
            code: createTest('class Child extends (class { end() { done(); } }) {} new Child().end();'),
            name: 'allows calling a method of an inline parent class'
        },
        {
            code: createInheritanceTest('static end() { done(); }', '', 'Child.end();'),
            name: 'allows calling an inherited static method'
        },
        {
            code: createInheritanceTest('constructor() { done(); }', '', 'new Child();'),
            name: 'allows creating an instance with an inherited constructor'
        },
        {
            code: createInheritanceTest('constructor() { done(); }', 'constructor() { super(); }', 'new Child();'),
            name: 'allows a constructor that calls the constructor of the parent'
        },
        {
            code: createInheritanceTest('end() { done(); }', 'end() { super.end(); }', 'new Child().end();'),
            name: 'allows a method that calls the method of the parent'
        },
        {
            code: createInheritanceTest('static end() { done(); }', 'static end() { super.end(); }', 'Child.end();'),
            name: 'allows a static method that calls the static method of the parent'
        },
        {
            code: createInheritanceTest('end() { done(); }', 'start() { this.end(); }', 'new Child().start();'),
            name: 'allows a method that calls an inherited method'
        },
        {
            code: createTest('class Stub { start() { this.end(); } end() { done(); } } new Stub().start();'),
            name: 'allows a method that calls another method'
        },
        {
            code: 'it("title", (done) => { this.run(done); });',
            name: 'allows passing the callback to a method of the module'
        },
        {
            code: createTest('class Stub { start = () => { this.end(); }; end() { done(); } } new Stub().start();'),
            name: 'allows a function in a field that calls a method'
        },
        {
            code: createTest('class Stub { static start() { this.end(); } static end() { done(); } } Stub.start();'),
            name: 'allows a static method that calls another static method'
        },
        {
            code: createTest('class Stub { constructor() { run(this); } end() { done(); } } new Stub();'),
            name: 'allows a constructor that passes the instance'
        },
        {
            code: createInheritanceTest('end = () => { done(); };', 'end() {}', 'new Child().end();'),
            name: 'allows calling an inherited field that hides a method'
        },
        {
            code: createTest('class Stub { end() {} end() { done(); } } new Stub().end();'),
            name: 'allows calling the last of two methods with the same name'
        },
        {
            code: createTest('class Stub { [first()]() { done(); } [second()]() {} } run(new Stub());'),
            name: 'allows passing an instance with several unknown method names'
        },
        {
            code: createTest(
                'class Stub { start() { return class { [this.end()]() {} }; } end() { done(); } } new Stub().start();'
            ),
            name: 'allows a computed method name that calls a method of the outer class'
        }
    ],
    invalid: [
        {
            code: createInheritanceTest('end() { done(); }', 'end() {}', 'new Child().end();'),
            name: 'reports calling a method that replaces the completing one'
        },
        {
            code: createInheritanceTest('end() { done(); }', 'end() {}', 'run(new Child());'),
            name: 'reports passing an instance with a method that replaces the completing one'
        },
        {
            code: createInheritanceTest('end() { done(); }', 'end;', 'new Child().end();'),
            name: 'reports calling an empty field that hides the completing method'
        },
        {
            code: createInheritanceTest('end() { done(); }', 'get end() { return other; }', 'new Child().end();'),
            name: 'reports calling the result of a getter that replaces the completing method'
        },
        {
            code: createInheritanceTest('static end = () => { done(); };', 'static end() {}', 'Child.end();'),
            name: 'reports calling a static method that replaces the completing field'
        },
        {
            code: createTest('class Parent {} class Child extends Parent { end() { done(); } } new Parent().end();'),
            name: 'reports calling a method of the child on the parent'
        },
        {
            code: createInheritanceTest('constructor() { done(); }', 'constructor() { other(); }', 'new Child();'),
            name: 'reports a constructor that does not call the constructor of the parent'
        },
        {
            code: createInheritanceTest('end() { done(); }', 'constructor() { super(); }', 'new Child();'),
            name: 'reports calling the constructor of the parent when only its method completes'
        },
        {
            code: createInheritanceTest(
                'end() {}',
                'start() { super.end(); } end() { done(); }',
                'new Child().start();'
            ),
            name: 'reports calling the method of the parent when only the own method completes'
        },
        {
            code: createTest('class Stub { static start() { this.end(); } end() { done(); } } Stub.start();'),
            name: 'reports a static method that calls an instance method'
        },
        {
            code: createTest(
                'class Stub { start() { run(function () { this.end(); }); } end() { done(); } } new Stub().start();'
            ),
            name: 'reports calling a method on another object in a nested function'
        },
        {
            code: createTest(
                'class Stub { start() { function go() { this.end(); } run(go); } end() { done(); } } new Stub().start();'
            ),
            name: 'reports calling a method on another object in a nested function declaration'
        },
        {
            code: createTest(
                'class Stub { start() { class Inner { static { this.end(); } } } end() { done(); } } new Stub().start();'
            ),
            name: 'reports calling a method on a nested class in its static block'
        },
        {
            code: createTest('class Stub extends Stub {} new Stub().end();'),
            name: 'reports calling an unknown method of a class that extends itself'
        },
        {
            code: createTest('class Stub extends Unknown {} new Stub().end();'),
            name: 'reports calling a method of an unknown parent class'
        },
        {
            code: createTest('const stub = { end() { super.end(); } }; stub.end();'),
            name: 'reports a method of an object that calls an unknown method with super'
        }
    ]
        .map(function (testCase) {
            return { ...testCase, errors: [ unhandledCallback ] };
        })
});
