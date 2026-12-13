import { suite, test } from 'mocha';
import { checkRuleEdits, checkSuggestionBoundary } from './mocha-suggestion.test-support.ts';

suite('Mocha callback and configuration edits', function () {
    suite('no-async-in-sync-tests', function () {
        test('leaves a promise factory selected through a variable unchanged', function () {
            checkSuggestionBoundary(
                'no-async-in-sync-tests',
                'it("test", function () { Promise[resolve]().then(work); });',
                null,
                {}
            );
        });

        test('leaves an unknown constructor chain report without an edit', function () {
            checkRuleEdits(
                'no-async-in-sync-tests',
                "it('test', function () { new Other(fn).then(work); });",
                [
                    { messageId: 'unexpectedPromiseAsyncOperation', line: 1, column: 26, fix: null, suggestions: [] }
                ],
                {}
            );
        });
    });

    suite('consistent-interface', function () {
        test('retains the Mocha import with a trailing comment', function () {
            checkRuleEdits(
                'consistent-interface',
                'import { "describe" as describe, "it" as it } from \'mocha\'; // inline\ndescribe("suite", fn); it("test", fn); before(fn);',
                [
                    { messageId: 'unexpectedInterface', line: 1, column: 24, fix: null, suggestions: [] },
                    { messageId: 'unexpectedInterface', line: 1, column: 42, fix: null, suggestions: [] }
                ],
                {
                    settings: { mocha: { interface: 'BDD' } },
                    rules: { 'mocha/consistent-interface': [ 'error', { interface: 'BDD' } ] }
                }
            );
        });

        test('removes unused imports before a subsequent standalone comment', function () {
            checkRuleEdits(
                'consistent-interface',
                'import { "describe" as describe, "it" as it } from \'mocha\';\n// nearby\ndescribe("suite", fn); it("test", fn); before(fn);',
                [
                    {
                        messageId: 'unexpectedInterface',
                        line: 1,
                        column: 24,
                        fix: '// nearby\ndescribe("suite", fn); it("test", fn); before(fn);',
                        suggestions: []
                    },
                    { messageId: 'unexpectedInterface', line: 1, column: 42, fix: null, suggestions: [] }
                ],
                {
                    settings: { mocha: { interface: 'BDD' } },
                    rules: { 'mocha/consistent-interface': [ 'error', { interface: 'BDD' } ] }
                }
            );
        });
    });

    suite('no-return-and-done', function () {
        test('preserves parenthesized callback completion', function () {
            checkRuleEdits(
                'no-return-and-done',
                "it('test', done => (done()));",
                [
                    {
                        messageId: 'implicitReturnWithCallback',
                        line: 1,
                        column: 21,
                        fix: null,
                        suggestions: [ {
                            description: 'Complete through the callback.',
                            output: "it('test', done => { (done()); });"
                        } ]
                    }
                ],
                {}
            );
        });
    });

    suite('no-return-from-async', function () {
        test('preserves the comment before an implicit async result', function () {
            checkRuleEdits(
                'no-return-from-async',
                "it('test', async()=>/* keep */ work());",
                [
                    {
                        messageId: 'implicitReturnWithAsync',
                        line: 1,
                        column: 32,
                        fix: null,
                        suggestions: [ {
                            description: 'Await the result without returning it.',
                            output: "it('test', async()=> {/* keep */ await work(); });"
                        } ]
                    }
                ],
                {}
            );
        });

        test('preserves indentation when removing an async return', function () {
            checkRuleEdits(
                'no-return-from-async',
                'it("test", async function () { return   await work(); });',
                [
                    {
                        messageId: 'unexpectedReturnWithAsync',
                        line: 1,
                        column: 32,
                        fix: null,
                        suggestions: [ {
                            description: 'Await the result without returning it.',
                            output: 'it("test", async function () { await work(); });'
                        } ]
                    }
                ],
                {}
            );
        });
    });

    suite('consistent-spacing-between-blocks', function () {
        test('keeps spacing before an existing blank line', function () {
            checkRuleEdits(
                'consistent-spacing-between-blocks',
                'it("one", fn);\n// detached\n\nit("two", fn);',
                [],
                {}
            );
        });
    });

    suite('limit-slow', function () {
        test('leaves a unary plus duration without an edit', function () {
            checkRuleEdits(
                'limit-slow',
                "const MAX = 5000; it('test', function () {}).slow(+1);",
                [
                    { messageId: 'unexpectedSlowOutsideRange', line: 1, column: 19, fix: null, suggestions: [] }
                ],
                { rules: { 'mocha/limit-slow': [ 'error', { mode: 'range', min: 10, max: 100 } ] } }
            );
        });
    });

    suite('no-async-and-done', function () {
        test('permits a bare return in callback mode', function () {
            checkRuleEdits(
                'no-async-and-done',
                "it('test', async function (done) { return; done(); });",
                [
                    {
                        messageId: 'unexpectedAsyncAndDone',
                        line: 1,
                        column: 12,
                        fix: null,
                        suggestions: [ {
                            description: 'Remove async to keep callback mode.',
                            output: "it('test', function (done) { return; done(); });"
                        } ]
                    }
                ],
                {}
            );
        });

        test('leaves a captured completion callback unchanged', function () {
            checkRuleEdits(
                'no-async-and-done',
                "it('test', async function (done) { const other = () => done(); });",
                [
                    { messageId: 'unexpectedAsyncAndDone', line: 1, column: 12, fix: null, suggestions: [] }
                ],
                {}
            );
        });
    });

    suite('no-code-after-done', function () {
        test('suggests one edit when either continuation runs after done', function () {
            checkRuleEdits(
                'no-code-after-done',
                'it("test", function (done) { if (err) { done(err); } if (flag) { left(); } else { right(); } });',
                [
                    {
                        messageId: 'unexpectedCodeAfterDone',
                        line: 1,
                        column: 66,
                        fix: null,
                        suggestions: [ {
                            description: 'Return after reporting the error.',
                            output:
                                'it("test", function (done) { if (err) { done(err);\nreturn; } if (flag) { left(); } else { right(); } });'
                        } ]
                    },
                    { messageId: 'unexpectedCodeAfterDone', line: 1, column: 83, fix: null, suggestions: [] }
                ],
                {}
            );
        });

        test('leaves the exit of a nested callback unchanged', function () {
            checkSuggestionBoundary(
                'no-code-after-done',
                'it("test", function (done) { const handler = () => { if (err) { done(err); } work(); }; handler(); });',
                null,
                {}
            );
        });

        test('leaves the callback call with two arguments unchanged', function () {
            checkRuleEdits(
                'no-code-after-done',
                "it('test', function (done) { const finish = done; const obj = { done }; if (err) { done(err, data); } work(); next(); });",
                [
                    { messageId: 'unexpectedCodeAfterDone', line: 1, column: 103, fix: null, suggestions: [] },
                    { messageId: 'unexpectedCodeAfterDone', line: 1, column: 111, fix: null, suggestions: [] }
                ],
                {}
            );
        });
    });
});
