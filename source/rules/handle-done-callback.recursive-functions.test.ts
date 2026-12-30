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

ruleTester.run('handle-done-callback', handleDoneCallbackRule, {
    valid: [
        {
            code: 'it("title", function (done) { const first = () => { if (ready) { done(); } else { second(); } }; ' +
                'const second = () => { setTimeout(first, 1); }; run(second); });',
            name: 'allows functions that repeat each other until one of them completes'
        },
        {
            code: 'it("title", function (done) { const first = () => { if (ready) { second(); } else { third(); } }; ' +
                'const second = () => { first(); }; const third = () => { fourth(); }; ' +
                'const fourth = () => { done(); }; run(second); });',
            name: 'allows functions that reach the callback through a chain of other functions'
        },
        {
            code: 'it("title", function (done) { const fail = () => { throw error; }; run(fail); });',
            name: 'allows handing off a function that always throws'
        }
    ],
    invalid: [
        {
            code: 'it("title", function (done) { const first = () => { if (ready) { second(); } }; ' +
                'const second = () => { first(); }; run(first); run(second); });',
            errors: [ unhandledCallback ],
            name: 'reports functions that call each other when one of them can end without completing'
        },
        {
            code: 'it("title", function (done) { const poll = () => { setTimeout(poll, 1); }; poll(); });',
            errors: [ unhandledCallback ],
            name: 'reports a function that only repeats itself'
        },
        {
            code: 'it("title", function (done) { const first = () => { second(); }; ' +
                'const second = () => { first(); }; run(first); });',
            errors: [ unhandledCallback ],
            name: 'reports functions that only call each other'
        },
        {
            code: 'it("title", function (done) { const repeat = () => { repeat(); }; ' +
                'const finish = () => { if (ready) { done(); } else { repeat(); } }; run(finish); });',
            errors: [ unhandledCallback ],
            name: 'reports a function with a branch that never reaches the callback'
        }
    ]
});
