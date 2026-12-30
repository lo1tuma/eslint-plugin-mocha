import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { noReturnAndDoneRule } from './no-return-and-done.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });
const message = 'Unexpected use of `return` in a test with callback';

ruleTester.run('no-return-and-done', noReturnAndDoneRule, {
    valid: [
        {
            code: 'it("title", function (done) { if (error) { return done(error); } done(); });',
            name: 'allows returning the callback call from a branch'
        },
        {
            code: 'it("title", function (done) { if (ready) { return; } done(); });',
            name: 'allows leaving a branch without a value'
        },
        {
            code: 'it("title", function (done) { if (!ready) { return this.skip(); } done(); });',
            name: 'allows returning from a branch that skips the test'
        }
    ],
    invalid: [
        {
            code: 'it("title", function (done) { if (ready) { return load(); } done(); });',
            errors: [ { message, line: 1, column: 44, endLine: 1, endColumn: 58, suggestions: [] } ],
            name: 'reports a value returned from a branch'
        },
        {
            code: 'it("title", function (done) { try { return load(done); } catch { return recover(); } });',
            errors: [
                { message, line: 1, column: 37, endLine: 1, endColumn: 55, suggestions: [] },
                { message, line: 1, column: 66, endLine: 1, endColumn: 83, suggestions: [] }
            ],
            name: 'reports every returned value of a try statement'
        },
        {
            code: 'it("title", function (done) { if (error) return done(error); return load(done); });',
            errors: [ {
                message,
                line: 1,
                column: 62,
                endLine: 1,
                endColumn: 80,
                suggestions: [ {
                    messageId: 'completeThroughCallback',
                    output: 'it("title", function (done) { if (error) return done(error); load(done); });'
                } ]
            } ],
            name: 'reports a returned value that follows an allowed return'
        }
    ]
});
