import assert from 'node:assert';
import { Linter } from 'eslint';
import { suite, test } from 'mocha';
import plugin from './plugin.ts';

type RuleName = keyof typeof plugin.rules;

function lint(rule: RuleName): Linter.Config {
    return { plugins: { mocha: plugin }, rules: { [`mocha/${rule}`]: 'error' } };
}

function firstSuggestion(
    linter: Linter,
    config: Linter.Config,
    code: string
): NonNullable<Linter.LintMessage['suggestions']>[number] {
    const [ suggestion ] = linter.verify(code, config).flatMap(function (message) {
        return message.suggestions ?? [];
    });
    if (suggestion === undefined) {
        assert.fail('Expected an editor suggestion.');
    }
    return suggestion;
}

function applySuggestion(rule: RuleName, code: string): string {
    const linter = new Linter();
    const config = lint(rule);
    const suggestion = firstSuggestion(linter, config, code);
    assert.strictEqual(linter.verifyAndFix(code, config).fixed, false);
    const { range, text } = suggestion.fix;
    const [ start, end ] = range;
    const updated = code.slice(0, start) + text + code.slice(end);
    assert.deepStrictEqual(linter.verify(updated, config), []);
    return updated;
}

suite('Mocha edits', function () {
    suite('Autofixes', function () {
        test('preserves comments when removing the async keyword', function () {
            const linter = new Linter();
            const code = 'describe("suite", async/* comment */()=>{});';
            const result = linter.verifyAndFix(code, lint('no-async-suite'));
            assert.deepStrictEqual(
                { output: result.output, messages: result.messages },
                { output: 'describe("suite", /* comment */()=>{});', messages: [] }
            );
        });

        test('retains the async keyword for asynchronous iteration and disposal', function () {
            const linter = new Linter();
            for (const body of [ 'for await (const item of items) {}', 'await using value = acquire();' ]) {
                const result = linter.verifyAndFix(
                    `describe("suite", async () => { ${body} });`,
                    lint('no-async-suite')
                );
                assert.strictEqual(result.fixed, false);
                assert.strictEqual(result.messages[0]?.ruleId, 'mocha/no-async-suite');
            }
        });

        test('retains unrelated import specifiers', function () {
            const linter = new Linter();
            const code = 'import { describe, alpha, beta } from "mocha"; describe("suite", fn); alpha(); beta();';
            const result = linter.verifyAndFix(code, lint('consistent-interface'));
            assert.deepStrictEqual(
                { output: result.output, messages: result.messages },
                { output: 'import { alpha, beta } from "mocha"; describe("suite", fn); alpha(); beta();', messages: [] }
            );
        });

        test('retains a trailing comment in CRLF source', function () {
            const linter = new Linter();
            const code = 'it("one", fn); // first test\r\nit("two", fn);';
            const result = linter.verifyAndFix(code, lint('consistent-spacing-between-blocks'));
            assert.deepStrictEqual(
                { output: result.output, messages: result.messages },
                { output: 'it("one", fn); // first test\r\n\r\nit("two", fn);', messages: [] }
            );
        });

        test('retains lexical bindings in arrows', function () {
            const linter = new Linter();
            for (const reference of [ 'this', 'arguments[0]', 'new.target' ]) {
                const code = `function register() { it("works", () => ${reference}); }`;
                const result = linter.verifyAndFix(code, lint('no-mocha-arrows'));
                assert.strictEqual(result.fixed, false);
                assert.strictEqual(result.messages[0]?.ruleId, 'mocha/no-mocha-arrows');
            }
        });
    });

    suite('Editor suggestions', function () {
        test('keeps promise completion by removing the unused callback parameter', function () {
            const result = applySuggestion('no-async-and-done', 'it("works", async done => work());');
            assert.strictEqual(result, 'it("works", async () => work());');
        });

        test('returns a known promise made in a synchronous test', function () {
            const result = applySuggestion(
                'no-async-in-sync-tests',
                'it("works", function () { Promise.resolve().then(check); });'
            );
            assert.strictEqual(result, 'it("works", function () { return Promise.resolve().then(check); });');
        });

        test('returns from the failure branch after invoking the callback', function () {
            const result = applySuggestion(
                'no-code-after-done',
                'it("works", function (done) { const err = check(); if (err) { done(err); } assertReady(); done(); });'
            );
            assert.match(result, /if \(err\) \{ done\(err\);\nreturn; \}/u);
            const linter = new Linter();
            assert.deepStrictEqual(linter.verify(result, lint('no-done-twice')), []);
        });

        test('localizes a fixture and cleans it up in each test', function () {
            const result = applySuggestion(
                'no-hooks',
                [
                    'describe("suite", function () {',
                    '    let fixture;',
                    '    before(function () { fixture = createFixture(); });',
                    '    afterEach(function () { fixture.close(); });',
                    '    it("one", function () { verify(fixture); });',
                    '    it("two", function () { verify(fixture); });',
                    '});'
                ]
                    .join('\n')
            );
            assert.strictEqual(result.match(/const fixture = createFixture\(\);/gu)?.length, 2);
            assert.strictEqual(result.match(/finally \{ fixture\.close\(\);/gu)?.length, 2);
        });

        test('moves suite setup into the test using its fixture', function () {
            const result = applySuggestion(
                'no-setup-in-suite',
                'describe("suite", function () { const fixture = create(); it("one", function () { check(fixture); }); });'
            );
            assert.match(result, /it\("one", function \(\) \{\nconst fixture = create\(\);\n/u);
        });

        test('scopes root hooks to the only suite', function () {
            const result = applySuggestion(
                'no-root-hooks',
                'before(function () { setup(); }); describe("suite", function () { it("one", function () {}); });'
            );
            assert.match(result, /describe\("suite", function \(\) \{\nbefore\(/u);
        });

        test('rejects shared fixture writes that cannot be localized', function () {
            const code = [
                'const cache = {};',
                'describe("suite", function () {',
                '    beforeEach(function () { cache.value = createFixture(); });',
                '    it("one", function () { verify(cache.value); });',
                '});'
            ]
                .join('\n');
            const linter = new Linter();
            const [ message ] = linter.verify(code, lint('no-hooks'));
            assert.strictEqual(message?.ruleId, 'mocha/no-hooks');
            assert.strictEqual(message.suggestions, undefined);
        });

        test('preserves the full title and attached comments when moving a suite', function () {
            const code = [
                'describe("outer", function () {',
                '    // The setup is specific to this suite.',
                '    describe("inner", function () {});',
                '});'
            ]
                .join('\n');
            const edited = applySuggestion('no-nested-suites', code);
            assert.match(edited, /\}\);\n\/\/ The setup is specific to this suite\.\n {4}describe\("outer inner"/u);
        });

        test('does not hoist a nested registration with a captured binding', function () {
            const code = [
                'it("outer", function () {',
                '    const fixture = createFixture();',
                '    it("inner", function () { check(fixture); });',
                '});'
            ]
                .join('\n');
            const linter = new Linter();
            const [ message ] = linter.verify(code, lint('no-nested-tests'));
            assert.strictEqual(message?.ruleId, 'mocha/no-nested-tests');
            assert.strictEqual(message.suggestions, undefined);
        });

        test('wraps contiguous top-level tests', function () {
            const result = applySuggestion(
                'no-top-level-tests',
                'it("one", function () {}); it("two", function () {});'
            );
            assert.match(result, /^describe\("tests", function \(\)/u);
        });
    });

    suite('Suggestion eligibility', function () {
        const cases: readonly (readonly [string, RuleName, string])[] = [
            [
                'keeps a named callback parameter',
                'no-async-and-done',
                'it("test", async function callback(done) {});'
            ],
            [
                'keeps a callback reachable through arguments',
                'no-async-and-done',
                'it("test", async function (done) { return arguments[0]; });'
            ],
            [
                'keeps a callback reachable through direct eval',
                'no-async-and-done',
                'it("test", async function (done) { eval("done()"); });'
            ],
            [
                'keeps a callback with parameter comments',
                'no-async-and-done',
                'it("test", async function (/* callback */ done) {});'
            ],
            [
                'retains async when the hook also awaits',
                'no-async-and-done',
                'it("test", async function (done) { await work(); done(); });'
            ],
            [
                'keeps a custom Promise binding',
                'no-async-in-sync-tests',
                'const Promise = promiseFactory(); it("test", function () { Promise.resolve().then(check); });'
            ],
            [
                'keeps a nonfinal promise expression',
                'no-async-in-sync-tests',
                'it("test", function () { Promise.resolve().then(check); check(); });'
            ],
            [
                'keeps a completion branch with a different error argument',
                'no-code-after-done',
                'it("test", function (done) { if (err) { done(other); } check(); });'
            ],
            [
                'keeps a completion branch with an else clause',
                'no-code-after-done',
                'it("test", function (done) { if (err) { done(err); } else {} check(); });'
            ],
            [
                'keeps a fixture read during its own setup',
                'no-hooks',
                'describe("suite", function () { let value; beforeEach(() => { value = value || make(); }); it("test", () => { check(value); }); });'
            ],
            [
                'keeps teardown for a callback-style test',
                'no-hooks',
                'describe("suite", function () { afterEach(() => { cleanup(); }); it("test", (done) => { done(); }); });'
            ],
            [
                'keeps teardown when completion depends on a returned value',
                'no-hooks',
                'describe("suite", function () { afterEach(() => { cleanup(); }); it("test", () => { return work(); }); });'
            ]
        ];

        for (const [ title, rule, code ] of cases) {
            test(title, function () {
                const linter = new Linter();
                const messages = linter.verify(code, lint(rule));
                assert.strictEqual(messages[0]?.ruleId, `mocha/${rule}`);
                assert.deepStrictEqual(
                    messages.flatMap(function (message) {
                        return message.suggestions ?? [];
                    }),
                    []
                );
            });
        }

        test('keeps callback completion when async is unnecessary', function () {
            const result = applySuggestion('no-async-and-done', 'it("works", async function (done) { run(done); });');
            assert.strictEqual(result, 'it("works", function (done) { run(done); });');
        });
    });
});
