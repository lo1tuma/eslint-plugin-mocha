import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { handleDoneCallbackRule } from './handle-done-callback.ts';

const ruleTester = new RuleTester();
const unhandledCallback = {
    message: 'Expected "done" callback to be handled.',
    line: 2,
    column: 23,
    endLine: 2,
    endColumn: 27
};

function createTest(outerStatements: string, statements: string): string {
    return `${outerStatements}\nit("title", function (done) { ${statements} });`;
}

ruleTester.run('handle-done-callback', handleDoneCallbackRule, {
    valid: [
        {
            code: createTest('let finish; emitter.on("end", () => finish());', 'finish = done; emitter.start();'),
            name: 'allows storing the callback in a variable outside the test'
        },
        {
            code: createTest('let finish; emitter.on("end", () => finish());', 'finish = () => { done(); };'),
            name: 'allows storing a function that completes in a variable outside the test'
        },
        {
            code: createTest('let hooks; emitter.on("end", () => hooks.end());', 'hooks = { end: done };'),
            name: 'allows storing an object with the callback in a variable outside the test'
        },
        {
            code: createTest('let finish; emitter.on("end", () => finish());', 'run(() => { finish = done; });'),
            name: 'allows storing the callback in a nested function'
        },
        {
            code: `describe("suite", function () {
                let finish;
                before(() => { emitter.on("end", () => finish()); });
                it("title", function (done) { finish = done; });
            });`,
            name: 'allows storing the callback in a variable of the surrounding suite'
        },
        {
            code: createTest('', 'finish = done;'),
            name: 'allows storing the callback in an undeclared variable'
        }
    ],
    invalid: [
        {
            code: createTest('let finish;', 'finish = done;'),
            name: 'reports storing the callback in a variable that is never read'
        },
        {
            code: createTest('', 'let finish; finish = done; run(() => finish);'),
            name: 'reports storing the callback in a variable of the test'
        },
        {
            code: createTest('', 'run(() => { let finish; finish = done; return finish; });'),
            name: 'reports storing the callback in a variable of a nested function'
        },
        {
            code: createTest('let finish; emitter.on("end", () => finish());', 'if (ready) { finish = done; }'),
            name: 'reports storing the callback on some paths only'
        },
        {
            code: createTest('let finish; emitter.on("end", () => finish());', 'finish = ready ? done : other;'),
            name: 'reports storing the callback in one branch of a condition only'
        },
        {
            code: createTest('let finish; emitter.on("end", () => finish());', 'finish ??= done;'),
            name: 'reports a conditional assignment to a variable outside the test'
        },
        {
            code: createTest(
                'let finish; emitter.on("end", () => finish());',
                'finish = () => { if (ready) { done(); } };'
            ),
            name: 'reports storing a function that completes on some paths only'
        }
    ]
        .map(function (testCase) {
            return { ...testCase, errors: [ unhandledCallback ] };
        })
});
