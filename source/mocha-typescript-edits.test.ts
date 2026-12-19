import { meta, parseForESLint } from '@typescript-eslint/parser';
import { suite, test } from 'mocha';
import { checkSuggestionBoundary } from './mocha-suggestion.test-support.ts';

const languageOptions = { parser: { meta, parseForESLint } };

suite('Typed Mocha edit boundaries', function () {
    test('preserves the this parameter when dropping an unused callback', function () {
        checkSuggestionBoundary(
            'no-async-and-done',
            'it("test", async function (this: Mocha.Context, done: Mocha.Done) { work(); });',
            'async function (this: Mocha.Context)',
            { languageOptions }
        );
    });

    test('leaves explicit async return types for manual edits', function () {
        checkSuggestionBoundary(
            'no-return-from-async',
            'it("test", async (): Promise<number> => run());',
            null,
            { languageOptions }
        );
    });

    test('preserves a callback with an explicit async return type', function () {
        checkSuggestionBoundary(
            'no-async-and-done',
            'it("test", async function (done: Mocha.Done): Promise<void> { done(); });',
            null,
            { languageOptions }
        );
    });

    test('preserves a shared fixture with an explicit type', function () {
        checkSuggestionBoundary(
            'no-hooks',
            'describe("suite", function () { let value: Fixture; beforeEach(() => { value = make(); }); it("test", () => { verify(value); }); });',
            null,
            { languageOptions }
        );
    });
});
