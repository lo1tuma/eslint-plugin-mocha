import { suite, test } from 'mocha';
import { checkSuggestionBoundary, type RuleName } from './mocha-suggestion.test-support.ts';

suite('Concrete suggestion boundaries', function () {
    const cases: readonly (readonly [string, RuleName, string, string | null])[] = [
        [
            'returns a Promise constructed in the test',
            'no-async-in-sync-tests',
            "it('test', function () { new Promise(executor).then(check); });",
            'return new Promise(executor).then(check);'
        ],
        [
            'keeps an optional promise chain diagnostic-only',
            'no-async-in-sync-tests',
            "it('test', function () { Promise.resolve().then?.(check); });",
            null
        ],
        [
            'unwraps a used callback with a synchronous for-of loop',
            'no-async-and-done',
            "it('test', async (done) => { for (const task of tasks) task(); done(); });",
            "it('test', (done) => { for"
        ],
        [
            'keeps an async generator callback',
            'no-async-and-done',
            "it('test', async function* (done) { done(); });",
            null
        ],
        [
            'keeps the keyword when the callback uses asynchronous disposal',
            'no-async-and-done',
            "it('test', async function (done) { await using value = acquire(); done(); });",
            null
        ],
        [
            'removes a trailing parameter comma',
            'no-async-and-done',
            "it('test', async function (done,) { work(); });",
            'async function ()'
        ],
        [
            'keeps callback completion when more than one argument is expected',
            'no-async-and-done',
            "it('test', async function (done, extra) { work(extra); });",
            null
        ],
        [
            'keeps callback completion for an expression body',
            'no-async-and-done',
            "it('test', async done => done());",
            null
        ],
        [
            'retains async when the hook also returns a value',
            'no-async-and-done',
            "it('test', async function (done) { done(); return work(); });",
            null
        ],
        [
            'drops a returned await without adding a second await',
            'no-return-from-async',
            "it('test', async function () { return await work(); });",
            '{ await work(); }'
        ],
        [
            'keeps an early async return',
            'no-return-from-async',
            "it('test', async function () { return work(); later(); });",
            null
        ],
        [
            'retains parentheses after an explicitly awaited return',
            'no-return-from-async',
            "it('test', async function () { return (await work()); });",
            null
        ],
        [
            'expands a compact await arrow',
            'no-return-from-async',
            "it('test', async()=>await work());",
            'async()=> { await work(); }'
        ],
        [
            'expands a compact arrow forwarding done',
            'no-return-and-done',
            "it('test', done=>work(done));",
            'done=> { work(done); }'
        ],
        [
            'keeps an early callback return',
            'no-return-and-done',
            "it('test', function (done) { return work(done); later(); });",
            null
        ],
        [
            'keeps a conditional completion without an error branch',
            'no-code-after-done',
            "it('test', function (done) { if (err) done(err); check(); });",
            null
        ],
        [
            'keeps a completion branch with several statements',
            'no-code-after-done',
            "it('test', function (done) { if (err) { log(err); done(err); } check(); });",
            null
        ],
        [
            'keeps a completion from a different branch shape',
            'no-code-after-done',
            "it('test', function (done) { if (err) { hold(done); } done(); check(); });",
            null
        ],
        [
            'keeps a nested callback completion diagnostic-only',
            'no-code-after-done',
            "it('test', function (done) { work(function () { done(); check(); }); });",
            null
        ],
        [
            'keeps an incomplete root hook group diagnostic-only',
            'no-root-hooks',
            "before(setup); unrelated(); describe('suite', function () {});",
            null
        ],
        [ 'keeps root hooks when there is no suite', 'no-root-hooks', 'before(setup); after(cleanup);', null ],
        [
            'keeps root hooks when the suite declares a variable',
            'no-root-hooks',
            "before(setup); describe('suite', function () { const value = acquire(); });",
            null
        ],
        [
            'moves a root hook group with two phases',
            'no-root-hooks',
            "before(setup); after(cleanup); describe('suite', function () {});",
            'before(setup);\nafter(cleanup);'
        ],
        [
            'appends a suffix to avoid an existing suite title',
            'no-top-level-tests',
            "describe('tests', function () {}); it('test', work); it('test two', function () {});",
            'describe("tests 2"'
        ],
        [
            'keeps a test wrapped in a value expression',
            'no-top-level-tests',
            "const registered = it('test', function () {});",
            null
        ],
        [
            'moves a nested suite with its trailing comment',
            'no-nested-suites',
            "describe('outer', function () {\n describe('inner', function () {}) // suite\n});",
            'describe("outer inner", function () {}); // suite'
        ],
        [
            'keeps a nested suite that uses eval',
            'no-nested-suites',
            "describe('outer', function () { describe('inner', function () { eval('work()'); }); });",
            null
        ],
        [
            'keeps a suite with an unsupported parent title',
            'no-nested-suites',
            "describe(title, function () { describe('inner', function () {}); });",
            null
        ],
        [
            'keeps a nested declaration outside the callback body',
            'no-nested-tests',
            "it('outer', function () { if (condition) it('inner', function () {}); });",
            null
        ],
        [
            'moves a simple standalone setup into every test',
            'no-setup-in-suite',
            "describe('suite', function () { setup(); it('one', function () {}); it('two', function () {}); });",
            '\nsetup();\n'
        ],
        [
            'keeps a suite fixture used by a nearby closure',
            'no-setup-in-suite',
            "describe('suite', function () { const fixture = make(); it('one', () => check(fixture)); });",
            null
        ],
        [
            'keeps hooks that depend on the Mocha context',
            'no-hooks',
            "describe('suite', function () { beforeEach(() => { this.reset(); }); it('test', () => { work(); }); });",
            null
        ],
        [
            'keeps a hook with an early return',
            'no-hooks',
            "describe('suite', function () { beforeEach(() => { if (!ready) return; work(); }); it('test', () => { work(); }); });",
            null
        ],
        [
            'keeps an awaited hook before a synchronous test',
            'no-hooks',
            "describe('suite', function () { beforeEach(async () => { await setup(); }); it('test', () => { work(); }); });",
            null
        ],
        [
            'moves asynchronous setup into an asynchronous test',
            'no-hooks',
            "describe('suite', function () { beforeEach(async () => { await setup(); }); it('test', async () => { await work(); }); });",
            'await setup();'
        ],
        [
            'delimits an inline hook without a semicolon',
            'no-hooks',
            "describe('suite', function () { beforeEach(() => { setup() }); it('test', () => { work(); }); });",
            'setup() \n;'
        ]
    ];

    for (const [ title, rule, code, snippet ] of cases) {
        test(title, function () {
            checkSuggestionBoundary(rule, code, snippet, {});
        });
    }
});
