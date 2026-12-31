import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { noReturnAndDoneRule } from './no-return-and-done.ts';
import { noReturnFromAsyncRule } from './no-return-from-async.ts';

const ruleTester = new RuleTester();
const loops = [ 'for (;;)', 'for (const key in entries)', 'for (const entry of entries)', 'while (waiting)' ];

ruleTester.run('no-return-and-done', noReturnAndDoneRule, {
    valid: [],
    invalid: [
        ...loops.map(function (loop) {
            return {
                code: `it("title", (done) => { ${loop} return load(done); });`,
                errors: [ {
                    messageId: 'unexpectedReturnWithCallback',
                    line: 1,
                    column: loop.length + 26,
                    endLine: 1,
                    endColumn: loop.length + 44,
                    suggestions: []
                } ],
                name: `keeps the return that ends a \`${loop}\` loop`
            };
        }),
        {
            code: 'it("title", (done) => { while (waiting) if (ready) return load(done); });',
            errors: [ {
                messageId: 'unexpectedReturnWithCallback',
                line: 1,
                column: 52,
                endLine: 1,
                endColumn: 70,
                suggestions: []
            } ],
            name: 'keeps a return in a branch of a loop'
        },
        {
            code: 'for (const title of titles) it(title, (done) => { if (ready) return load(done); });',
            errors: [ {
                messageId: 'unexpectedReturnWithCallback',
                line: 1,
                column: 62,
                endLine: 1,
                endColumn: 80,
                suggestions: [ {
                    messageId: 'completeThroughCallback',
                    output: 'for (const title of titles) it(title, (done) => { if (ready) load(done); });'
                } ]
            } ],
            name: 'suggests removing the return of a test that is defined in a loop'
        }
    ]
});

ruleTester.run('no-return-from-async', noReturnFromAsyncRule, {
    valid: [],
    invalid: [
        {
            code: 'it("title", async () => { for (const entry of entries) return load(entry); });',
            errors: [ {
                messageId: 'unexpectedReturnWithAsync',
                line: 1,
                column: 56,
                endLine: 1,
                endColumn: 75,
                suggestions: []
            } ],
            name: 'keeps the return that ends a loop in an async test'
        }
    ]
});
