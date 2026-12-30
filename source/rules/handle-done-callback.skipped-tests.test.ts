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
            code: 'it("title", function (done) { if (ready) { done(); } else { this.skip(); } });',
            name: 'allows skipping the test instead of completing it'
        },
        {
            code: 'it("title", function (done) { if (!ready) { return this["skip"](); } done(); });',
            name: 'allows returning after skipping the test'
        },
        {
            code: 'before(function (done) { connect(() => { this.skip(); }); });',
            name: 'allows skipping from a nested arrow function'
        }
    ],
    invalid: [
        {
            code: 'it("title", function (done) { if (ready) { this.skip(); } });',
            errors: [ unhandledCallback ],
            name: 'reports the path that neither skips nor completes'
        },
        {
            code: 'it("title", function (done) { run(function () { this.skip(); }); });',
            errors: [ unhandledCallback ],
            name: 'reports skipping through the context of another function'
        },
        {
            code: 'it("title", function (done) { suite.skip(); });',
            errors: [ unhandledCallback ],
            name: 'reports calling skip on another object'
        },
        {
            code: 'it("title", function (done) { this.slow(); });',
            errors: [ unhandledCallback ],
            name: 'reports calling another method of the context'
        },
        {
            code: 'it("title", (done) => { this.skip(); });',
            errors: [ { ...unhandledCallback, column: 14, endColumn: 18 } ],
            name: 'reports skipping from an arrow function without a Mocha context'
        }
    ]
});
