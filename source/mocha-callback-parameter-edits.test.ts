import { meta, parseForESLint } from '@typescript-eslint/parser';
import { suite, test } from 'mocha';
import { checkRuleEdits } from './mocha-suggestion.test-support.ts';

const languageOptions = { parser: { meta, parseForESLint } };

suite('Mocha callback parameter edits', function () {
    suite('no-async-and-done', function () {
        test('preserves comments following a callback parameter', function () {
            checkRuleEdits(
                'no-async-and-done',
                'it("test", async (done /* reason */) => { work(); });',
                [
                    { messageId: 'unexpectedAsyncAndDone', line: 1, column: 12, fix: null, suggestions: [] }
                ],
                { languageOptions }
            );
        });

        test('keeps callback mode when several calls use the callback', function () {
            checkRuleEdits(
                'no-async-and-done',
                'it("test", async function (done) { done(); run(done); });',
                [
                    {
                        messageId: 'unexpectedAsyncAndDone',
                        line: 1,
                        column: 12,
                        fix: null,
                        suggestions: [ {
                            description: 'Remove async to keep callback mode.',
                            output: 'it("test", function (done) { done(); run(done); });'
                        } ]
                    }
                ],
                {}
            );
        });

        test('preserves comments inside a typed parameter', function () {
            checkRuleEdits(
                'no-async-and-done',
                'it("test", async (done /* reason */: Done) => { work(); });',
                [
                    { messageId: 'unexpectedAsyncAndDone', line: 1, column: 12, fix: null, suggestions: [] }
                ],
                { languageOptions }
            );
        });
    });
});
