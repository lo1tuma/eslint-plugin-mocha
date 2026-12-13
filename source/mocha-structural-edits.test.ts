import type { Linter } from 'eslint';
import { suite, test } from 'mocha';
import { checkSuggestionBoundary, type RuleName, type SuggestionExpectation } from './mocha-suggestion.test-support.ts';

type ConfiguredCase = readonly [RuleName, string, Readonly<Record<string, unknown>>, SuggestionExpectation];

suite('Configured and structural Mocha edits', function () {
    const configured: readonly ConfiguredCase[] = [
        [
            'consistent-structure',
            "describe('suite', function () { it('test', function () {}); before(function () {}); });",
            { order: 'hooks-tests-suites' },
            {
                output: "describe('suite', function () { before(function () {});\nit('test', function () {}); });",
                description: 'Reorder Mocha declarations.'
            }
        ],
        [
            'consistent-structure',
            "describe('suite', function () { afterEach(function () {}); it('test', function () {}); beforeEach(function () {}); });",
            { hookOrder: 'setup-teardown' },
            {
                output:
                    "describe('suite', function () { beforeEach(function () {});\nit('test', function () {});\nafterEach(function () {}); });",
                description: 'Reorder Mocha declarations.'
            }
        ],
        [
            'consistent-structure',
            "describe('suite', function () { describe('nested', function () {}); it('test', function () {}); });",
            { disallowMixedTestsAndSuites: true },
            {
                output:
                    "describe('suite', function () { describe('nested', function () {}); describe(\"tests\", function () {\nit('test', function () {});\n}); });",
                description: 'Group direct tests in a child suite.'
            }
        ],
        [
            'consistent-structure',
            "describe('suite', function () { beforeEach(() => { this.reset(); }); beforeEach(() => {}); });",
            { disallowDuplicateHooks: true },
            null
        ],
        [
            'consistent-structure',
            "describe('suite', function () { beforeEach(async () => {}); beforeEach(() => {}); });",
            { disallowDuplicateHooks: true },
            null
        ],
        [
            'consistent-structure',
            "describe('suite', function () { beforeEach(() => {}); beforeEach(() => work()); });",
            { disallowDuplicateHooks: true },
            null
        ],
        [
            'consistent-structure',
            "describe('suite', function () { beforeEach(function (done) {}); beforeEach(() => {}); });",
            { disallowDuplicateHooks: true },
            null
        ],
        [
            'consistent-structure',
            "describe('suite', function () { beforeEach(() => {}); afterEach(() => {}); beforeEach(() => {}); });",
            { disallowDuplicateHooks: true },
            null
        ],
        [
            'consistent-structure',
            "describe('suite', function () { beforeEach(() => {}); /* setup */ beforeEach(() => {}); });",
            { disallowDuplicateHooks: true },
            null
        ],
        [
            'consistent-structure',
            "describe('suite', function () { afterEach(() => {}); beforeEach(() => {}); after(() => {}); before(() => {}); });",
            { hookOrder: 'setup-teardown' },
            {
                output:
                    "describe('suite', function () { before(() => {});\nbeforeEach(() => {});\nafterEach(() => {});\nafter(() => {}); });",
                description: 'Reorder Mocha declarations.'
            }
        ],
        [ 'limit-timeout', "it('test', function () {}).timeout(1000);", { mode: 'max', max: 0 }, null ],
        [ 'limit-retries', "it('test', function () {}).retries(1);", { mode: 'max', max: -1 }, null ]
    ];

    const structural: readonly ConfiguredCase[] = [
        [ 'no-top-level-tests', "const describe = factory(); it('test', function () {});", {}, null ],
        [ 'no-top-level-tests', "import { describe as group, it } from 'mocha'; it('test', function () {});", {
            mocha: { interface: 'require' }
        }, {
            output:
                "import { describe as group, it } from 'mocha'; group(\"tests\", function () {\nit('test', function () {});\n});",
            description: 'Wrap these tests in a suite.'
        } ],
        [ 'no-top-level-tests', "import { it } from 'mocha'; it('test', function () {});", {
            mocha: { interface: 'require' }
        }, null ],
        [
            'no-top-level-tests',
            "it('one', function () {}); work(); it('two', function () {});",
            {},
            'describe("tests"'
        ],
        [
            'no-hooks',
            "describe('suite', function () { let value; beforeEach(() => { value++; }); it('test', () => { check(value); }); });",
            {},
            null
        ],
        [
            'no-hooks',
            "describe('suite', function () { let value; beforeEach(() => { value += 1; }); it('test', () => { check(value); }); });",
            {},
            null
        ],
        [
            'no-hooks',
            "describe('suite', function () { const value = make(); beforeEach(() => { setup(value); }); it('test', () => { check(value); }); });",
            {},
            {
                output:
                    "describe('suite', function () { const value = make();  it('test', () => { setup(value); \n check(value); \n}); });",
                description: 'Inline setup and teardown in each test.'
            }
        ],
        [
            'no-hooks',
            "describe('suite', function () { let value; beforeEach(() => { work(value = make()); }); it('test', () => { check(value); }); });",
            {},
            null
        ],
        [
            'no-hooks',
            "describe('suite', function () { beforeEach(() => { setup(); }); it('test', () => work()); });",
            {},
            null
        ],
        [
            'no-hooks',
            "describe('suite', function () { beforeEach(() => { setup(); }); runner.register(() => {}); it('test', () => { work(); }); });",
            {},
            null
        ],
        [ 'no-root-hooks', "before(setup); describe('suite', callback);", {}, null ],
        [ 'no-root-hooks', "before(setup); describe('suite', function (arg) { work(arg); });", {}, null ],
        [
            'no-root-hooks',
            "before(setup); sideEffect(); after(cleanup); describe('suite', function () {});",
            {},
            null
        ],
        [
            'no-nested-suites',
            "describe('outer', function () { const child = describe('inner', function () {}); });",
            {},
            null
        ],
        [
            'no-nested-suites',
            "describe('outer', function () { if (flag) describe('inner', function () {}); });",
            {},
            null
        ],
        [ 'no-nested-tests', "it('outer', () => () => { it('inner', function () {}); });", {}, null ],
        [
            'no-code-after-done',
            "it('test', function (done) { if (err) { const state = 0; } done(); a(); b(); });",
            {},
            null
        ],
        [ 'no-code-after-done', "it('test', function (done) { if (err) { a = done(); } check(); });", {}, null ],
        [ 'no-code-after-done', "it('test', function (done) { if (err) { done?.(err); } check(); });", {}, null ],
        [
            'no-code-after-done',
            "it('test', function (done) { if (err) { done(err); } if (flag) check(); finalCheck(); });",
            {},
            {
                output:
                    "it('test', function (done) { if (err) { done(err);\nreturn; } if (flag) check(); finalCheck(); });",
                description: 'Return after reporting the error.'
            }
        ]
    ];

    for (const [ rule, code, options, expected ] of configured) {
        test(`${rule} for ${code}`, function () {
            checkSuggestionBoundary(rule, code, expected, { rules: { [`mocha/${rule}`]: [ 'error', options ] } });
        });
    }

    for (const [ rule, code, settings, expected ] of structural) {
        test(`${rule} for ${code}`, function () {
            checkSuggestionBoundary(rule, code, expected, { settings });
        });
    }
    const boundaries: readonly (readonly [RuleName, string, SuggestionExpectation, Linter.Config])[] = [
        [
            'consistent-interface',
            "import { /* retained */ describe } from 'mocha'; describe('suite', body);",
            null,
            {}
        ],
        [ 'consistent-interface', "import { describe } from 'mocha'; // retained\ndescribe('suite', body);", null, {} ],
        [
            'consistent-structure',
            "describe('suite', function () { it('test', function () {}); before(setup); });",
            null,
            { rules: { 'mocha/consistent-structure': [ 'error', { order: 'hooks-tests-suites' } ] } }
        ],
        [
            'consistent-structure',
            "describe('suite', function () { it('test', function () {}); relay(before(function () {})); });",
            null,
            { rules: { 'mocha/consistent-structure': [ 'error', { order: 'hooks-tests-suites' } ] } }
        ],
        [
            'consistent-structure',
            "describe('suite', function () { it('test', function () {}); const fixture = make(); before(function () {}); });",
            null,
            { rules: { 'mocha/consistent-structure': [ 'error', { order: 'hooks-tests-suites' } ] } }
        ],
        [
            'consistent-structure',
            "import { describe, before, it } from 'mocha'; describe('suite', function () { it('test', function () {}); before(function () {}); });",
            null,
            {
                settings: { mocha: { interface: 'require' } },
                rules: { 'mocha/consistent-structure': [ 'error', { order: 'hooks-tests-suites' } ] }
            }
        ],
        [
            'no-hooks',
            "describe('suite', function () { beforeEach(() => { setup(); }); if (condition) it('test', () => { work(); }); });",
            null,
            {}
        ],
        [
            'no-hooks',
            "describe('suite', function () { const it = testFactory(); beforeEach(() => { setup(); }); it('test', () => { work(); }); });",
            null,
            {}
        ],
        [
            'no-hooks',
            "describe('suite', function () { let unused; beforeEach(() => { setup(); }); it('test', () => { work(); }); });",
            {
                output: "describe('suite', function () { let unused;  it('test', () => { setup(); \n work(); \n}); });",
                description: 'Inline setup and teardown in each test.'
            },
            {}
        ],
        [ 'no-root-hooks', "before(setup); helper(); describe('suite', function () {}); after(cleanup);", null, {} ],
        [
            'max-top-level-suites',
            "if (condition) describe('one', function () {}); describe('two', function () {});",
            null,
            {}
        ],
        [ 'no-nested-tests', "it.only('outer', function () { it('inner', function () {}); });", null, {} ],
        [
            'no-nested-suites',
            "describe('outer', function () { function register() { describe('inner', function () {}); } });",
            null,
            {}
        ],
        [
            'no-setup-in-suite',
            "describe('suite', function () { if (flag) { setup(); } it('test', function () {}); });",
            null,
            {}
        ],
        [
            'no-setup-in-suite',
            "describe('suite', function () { const it = factory(); setup(); it('test', function () {}); });",
            null,
            {}
        ],
        [
            'no-async-in-sync-tests',
            "it('test', function () { Promise.resolve().then(check); });",
            {
                output: "it('test', function () { return Promise.resolve().then(check); });",
                description: 'Return the promise to Mocha.'
            },
            { languageOptions: { globals: { Promise: 'readonly' } } }
        ],
        [
            'no-code-after-done',
            "it('test', function (done) { const complete = done; if (err) { complete(err); } check(); });",
            null,
            {}
        ],
        [
            'no-code-after-done',
            "it('test', function (done) { const handler = { done }; if (err) { handler.done(err); } check(); });",
            null,
            {}
        ],
        [ 'no-code-after-done', "it('test', done => (done(), check()));", null, {} ],
        [ 'no-exclusive-tests', "it[('only')]('test', function () {});", null, {} ],
        [ 'no-exclusive-tests', "it?.only('test', function () {});", null, {} ],
        [
            'no-async-in-sync-tests',
            'it("test", function () { Promise.resolve().then(check); });',
            'return Promise.resolve()',
            { languageOptions: { ecmaVersion: 5, sourceType: 'script' } }
        ],
        [
            'no-nested-suites',
            'describe("outer", function () { describe(dynamic, function () { describe("inner", function () {}); }); });',
            null,
            {}
        ],
        [ 'no-setup-in-suite', 'describe("suite", () => setup());', null, {} ],
        [ 'no-async-in-sync-tests', 'it("test", function () { promise.then(check); });', null, {} ],
        [
            'consistent-structure',
            'describe("suite", function () { beforeEach(() => { one(); }); beforeEach(() => { two(); }); });',
            '{ one(); }\n{ two(); }',
            { rules: { 'mocha/consistent-structure': [ 'error', { disallowDuplicateHooks: true } ] } }
        ],
        [
            'no-hooks',
            'describe("suite", function () { let first; let second; beforeEach(() => { first = one(); second = two(); }); it("test", () => { verify(first, second); }); });',
            'const first = one(); const second = two();',
            {}
        ]
    ];

    for (const [ rule, code, expected, config ] of boundaries) {
        test(`${rule} for ${code}`, function () {
            checkSuggestionBoundary(rule, code, expected, config);
        });
    }
});
