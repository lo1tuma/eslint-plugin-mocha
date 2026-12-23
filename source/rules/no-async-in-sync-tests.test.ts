import assert from 'node:assert';
import { meta, parseForESLint as parseTypescript } from '@typescript-eslint/parser';
import { suite, test } from 'mocha';
import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { withInterface } from '../mocha-interface-test-cases.ts';
import { isRecord } from '../record.ts';
import { noAsyncInSyncTestsRule } from './no-async-in-sync-tests.ts';

const slowTypedTestTimeout = 30_000;
const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });
const { pathname: projectRoot } = new URL('../../', import.meta.url);
const { pathname: typescriptFilename } = new URL('./no-async-in-sync-tests.fixture.ts', import.meta.url);
const allowSetTimeoutOption = { allowedAsyncMethods: [ 'setTimeout' ] };
const defaultAllowedAsyncMethods = [
    'setImmediate',
    'setInterval',
    'setTimeout',
    'queueMicrotask',
    'process.nextTick',
    'global.setImmediate',
    'global.setInterval',
    'global.setTimeout',
    'global.queueMicrotask',
    'globalThis.setImmediate',
    'globalThis.setInterval',
    'globalThis.setTimeout',
    'globalThis.queueMicrotask',
    'window.setInterval',
    'window.setTimeout',
    'window.queueMicrotask'
] as const;
const typescriptLanguageOptions = {
    parser: { meta, parseForESLint: parseTypescript },
    parserOptions: {
        projectService: { allowDefaultProject: [ 'source/rules/*.fixture.ts' ] },
        tsconfigRootDir: projectRoot
    },
    sourceType: 'module'
} as const;
type RuleTesterTestFunction = (testName: string, callback: () => void) => unknown;
type TimedTest = {
    timeout: (duration: number) => void;
};

function getRuleTesterTestFunction(testFn: typeof RuleTester.it): RuleTesterTestFunction {
    if (testFn === null) {
        throw new Error('Expected RuleTester.it to be available.');
    }

    return testFn;
}

const defaultIt = getRuleTesterTestFunction(RuleTester.it);
const defaultItOnly = getRuleTesterTestFunction(RuleTester.itOnly);

function hasTimeoutMethod(value: unknown): value is TimedTest {
    return isRecord(value) && typeof value.timeout === 'function';
}

function withLongerTimeout(testFn: RuleTesterTestFunction): RuleTesterTestFunction {
    return function runWithLongerTimeout(testName, callback): void {
        const testCase = testFn(testName, callback);

        if (hasTimeoutMethod(testCase)) {
            testCase.timeout(slowTypedTestTimeout);
        }
    };
}

suite('no-async-in-sync-tests', function () {
    RuleTester.it = withLongerTimeout(defaultIt);
    RuleTester.itOnly = withLongerTimeout(defaultItOnly);

    ruleTester.run('no-async-in-sync-tests', noAsyncInSyncTestsRule, {
        valid: [
            'it("test", () => { if (flag) { setTimeout(work); return load().then(check); } });',
            'it("test", () => { if (flag) return first().then(check); return second().then(check); });',
            'it("test", () => { if (flag) return Promise.resolve(); return Promise.reject(error); });',
            'it("test", () => { return flag && load().then(check); });',
            'it("test", () => { return value = load().then(check); });',
            'it("test", () => { try { setTimeout(work); return load().then(check); } finally { cleanup(); } });',
            'it("test", () => { try { setTimeout(work); return; } finally { return load().then(check); } });',
            'it("", function () {});',
            'it("", function (done) { load(function (error) { done(error); }); });',
            'it("", function () { load(function () {}); });',
            'it("", async function () { await load(); });',
            'it("", function () { return load().then(function () {}); });',
            'it("", function () { return; });',
            'it("", () => load().then(function () {}));',
            'it("", function () { promise[method](cleanup); });',
            'it("", function () { return 42; });',
            'it("", function (done) { setTimeout(done, 0); });',
            'before(function () { return task().finally(cleanup); });',
            'describe("", function () { load().then(function () {}); });',
            {
                code: 'it("", function () { setTimeout(work, 0); });',
                options: [ allowSetTimeoutOption ],
                name: 'allows configured scheduled async methods'
            },
            {
                filename: typescriptFilename,
                code: 'it("", function () { return returnsPromise(); });\n' +
                    'declare function returnsPromise(): Promise<number>;',
                languageOptions: typescriptLanguageOptions
            },
            withInterface('TDD', 'test("", function () { return task().then(function () {}); });'),
            {
                code: 'it("", () => { setTimeout(work); return Promise.reject(error); });',
                name: 'allows scheduled work before a returned rejection'
            },
            {
                code: 'it("", function () { promise[then](cleanup); });',
                name: 'ignores computed properties named like a promise method'
            },
            {
                code: 'class Queue { #then() {} register() { it("", () => { this.#then(cleanup); }); } }',
                name: 'ignores private methods named like a promise method'
            },
            {
                code: 'it("", async function () { load().then(check); });',
                name: 'ignores async functions'
            }
        ],

        invalid: [
            {
                code: 'it("test", () => { try { return load().then(check); } finally { return; } });',
                errors: [ {
                    messageId: 'unexpectedPromiseAsyncOperation',
                    line: 1,
                    column: 33,
                    endLine: 1,
                    endColumn: 51
                } ],
                name: 'reports a promise when finally overrides the return'
            },
            {
                code: 'it("test", () => { return setTimeout(work) ? load().then(check) : 0; });',
                errors: [ {
                    messageId: 'unexpectedScheduledAsyncOperation',
                    line: 1,
                    column: 27,
                    endLine: 1,
                    endColumn: 43
                } ],
                name: 'reports scheduled work in the condition of a mixed return'
            },
            {
                code: 'it("test", () => { return (load().then(check), 0); });',
                errors: [ {
                    messageId: 'unexpectedPromiseAsyncOperation',
                    line: 1,
                    column: 28,
                    endLine: 1,
                    endColumn: 46
                } ],
                name: 'reports a promise discarded by a sequence expression'
            },
            {
                code: 'it("test", () => { return value += load().then(check); });',
                errors: [ {
                    messageId: 'unexpectedPromiseAsyncOperation',
                    line: 1,
                    column: 36,
                    endLine: 1,
                    endColumn: 54
                } ],
                name: 'reports a promise consumed by a compound assignment'
            },
            {
                code: 'it("test", () => { return void load().then(check); });',
                errors: [ {
                    messageId: 'unexpectedPromiseAsyncOperation',
                    line: 1,
                    column: 32,
                    endLine: 1,
                    endColumn: 50
                } ]
            },
            {
                code: 'it("test", () => { if (flag) return load().then(check); setTimeout(work); });',
                errors: [ {
                    messageId: 'unexpectedScheduledAsyncOperation',
                    line: 1,
                    column: 57,
                    endLine: 1,
                    endColumn: 73
                } ]
            },
            {
                code: 'it("test", () => { setTimeout(work); if (flag) return load().then(check); });',
                errors: [ {
                    messageId: 'unexpectedScheduledAsyncOperation',
                    line: 1,
                    column: 20,
                    endLine: 1,
                    endColumn: 36
                } ]
            },
            {
                code: 'it("", function () { load(function (error) {}); });',
                errors: [ {
                    messageId: 'unexpectedCallbackAsyncOperation',
                    line: 1,
                    column: 22,
                    endLine: 1,
                    endColumn: 47
                } ]
            },
            {
                code: 'it("", function () { load(function (err, result) { use(result); }); });',
                errors: [ {
                    messageId: 'unexpectedCallbackAsyncOperation',
                    line: 1,
                    column: 22,
                    endLine: 1,
                    endColumn: 67
                } ]
            },
            {
                code: 'it("", function () { return load(function (error) {}); });',
                errors: [ {
                    messageId: 'unexpectedCallbackAsyncOperation',
                    line: 1,
                    column: 29,
                    endLine: 1,
                    endColumn: 54
                } ]
            },
            {
                code: 'it("", function () { load().then(function () {}); });',
                errors: [ {
                    messageId: 'unexpectedPromiseAsyncOperation',
                    line: 1,
                    column: 22,
                    endLine: 1,
                    endColumn: 49
                } ]
            },
            {
                code: 'it("", function () { something(load().catch(function (reason) {})); });',
                errors: [ {
                    messageId: 'unexpectedPromiseAsyncOperation',
                    line: 1,
                    column: 32,
                    endLine: 1,
                    endColumn: 66
                } ]
            },
            {
                code: 'it("", function () { promise["then"](cleanup); });',
                errors: [ {
                    messageId: 'unexpectedPromiseAsyncOperation',
                    line: 1,
                    column: 22,
                    endLine: 1,
                    endColumn: 46
                } ]
            },
            {
                code: 'it("test", (done = undefined) => { setTimeout(work); });',
                errors: [ {
                    messageId: 'unexpectedScheduledAsyncOperation',
                    line: 1,
                    column: 36,
                    endLine: 1,
                    endColumn: 52
                } ]
            },
            {
                code: 'it("test", (...args) => { setTimeout(work); });',
                errors: [ {
                    messageId: 'unexpectedScheduledAsyncOperation',
                    line: 1,
                    column: 27,
                    endLine: 1,
                    endColumn: 43
                } ]
            },
            ...defaultAllowedAsyncMethods.map(function (methodCall) {
                const expression = methodCall === 'setInterval' || methodCall.endsWith('.setInterval')
                    ? `${methodCall}(work, 0);`
                    : `${methodCall}(work);`;

                return {
                    code: `it("", function () { ${expression} });`,
                    errors: [ { messageId: 'unexpectedScheduledAsyncOperation' } ]
                };
            }),
            {
                code: 'it("", function () { promise?.then(cleanup); });',
                languageOptions: { ecmaVersion: 2020 },
                errors: [ {
                    messageId: 'unexpectedPromiseAsyncOperation',
                    line: 1,
                    column: 22,
                    endLine: 1,
                    endColumn: 44
                } ]
            },
            {
                code: 'it("", function () { promise.then?.(cleanup); });',
                languageOptions: { ecmaVersion: 2020 },
                errors: [ {
                    messageId: 'unexpectedPromiseAsyncOperation',
                    line: 1,
                    column: 22,
                    endLine: 1,
                    endColumn: 45
                } ]
            },
            {
                code: 'it("", function () { (promise?.then)(cleanup); });',
                languageOptions: { ecmaVersion: 2020 },
                errors: [ {
                    messageId: 'unexpectedPromiseAsyncOperation',
                    line: 1,
                    column: 22,
                    endLine: 1,
                    endColumn: 46
                } ]
            },
            {
                code: 'it("", () => load(function (error) {}));',
                languageOptions: { ecmaVersion: 6 },
                errors: [ {
                    messageId: 'unexpectedCallbackAsyncOperation',
                    line: 1,
                    column: 14,
                    endLine: 1,
                    endColumn: 39
                } ]
            },
            {
                code: 'before(function () { initialize(function (error) {}); });',
                errors: [ {
                    messageId: 'unexpectedCallbackAsyncOperation',
                    line: 1,
                    column: 22,
                    endLine: 1,
                    endColumn: 53
                } ]
            },
            withInterface('TDD', {
                code: 'test("", function () { task().finally(cleanup); });',
                errors: [ { messageId: 'unexpectedPromiseAsyncOperation' } ]
            }),
            {
                filename: typescriptFilename,
                code: 'it("", function () { returnsPromise(); });\n' +
                    'declare function returnsPromise(): Promise<number>;',
                languageOptions: typescriptLanguageOptions,
                errors: [ {
                    messageId: 'unexpectedPromiseAsyncOperation',
                    line: 1,
                    column: 22,
                    endLine: 1,
                    endColumn: 38,
                    suggestions: [ {
                        messageId: 'returnPromise',
                        output: 'it("", function () { return returnsPromise(); });\n' +
                            'declare function returnsPromise(): Promise<number>;'
                    } ]
                } ]
            },
            {
                filename: typescriptFilename,
                code: 'it("", function () { load(function (error) {}); });\n' +
                    'declare function load(callback: (error: Error | null) => void): void;',
                languageOptions: typescriptLanguageOptions,
                errors: [ {
                    messageId: 'unexpectedCallbackAsyncOperation',
                    line: 1,
                    column: 22,
                    endLine: 1,
                    endColumn: 47
                } ]
            },
            {
                filename: typescriptFilename,
                code: 'it("", function (this: Mocha.Context) { returnsPromise(); });\n' +
                    'declare function returnsPromise(): Promise<number>;',
                languageOptions: typescriptLanguageOptions,
                errors: [ {
                    messageId: 'unexpectedPromiseAsyncOperation',
                    line: 1,
                    column: 41,
                    endLine: 1,
                    endColumn: 57,
                    suggestions: [ {
                        messageId: 'returnPromise',
                        output: 'it("", function (this: Mocha.Context) { return returnsPromise(); });\n' +
                            'declare function returnsPromise(): Promise<number>;'
                    } ]
                } ]
            },
            {
                code: 'it("", () => { load().then(check); Promise.resolve(); });',
                errors: [ {
                    messageId: 'unexpectedPromiseAsyncOperation',
                    line: 1,
                    column: 16,
                    endLine: 1,
                    endColumn: 34
                } ],
                name: 'leaves an earlier promise unchanged when the final statement is another promise'
            },
            {
                code: 'it("", () => { setTimeout(work); Promise.resolve().then(check); });',
                errors: [ {
                    messageId: 'unexpectedScheduledAsyncOperation',
                    line: 1,
                    column: 16,
                    endLine: 1,
                    endColumn: 32
                }, {
                    messageId: 'unexpectedPromiseAsyncOperation',
                    line: 1,
                    column: 34,
                    endLine: 1,
                    endColumn: 63
                } ],
                name: 'leaves a final promise unchanged when other async work remains'
            },
            {
                code: 'it("", () => { Promise.resolve(function (error) {}); });',
                errors: [ {
                    messageId: 'unexpectedCallbackAsyncOperation',
                    line: 1,
                    column: 16,
                    endLine: 1,
                    endColumn: 52
                } ],
                name: 'leaves callback-based work passed to a promise factory unchanged'
            }
        ]
    });

    RuleTester.it = defaultIt;
    RuleTester.itOnly = defaultItOnly;

    test('no-async-in-sync-tests metadata defaults to allowing no additional async methods', function () {
        assert.deepStrictEqual(noAsyncInSyncTestsRule.meta?.defaultOptions, [ { allowedAsyncMethods: [] } ]);
    });
});
