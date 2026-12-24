import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { noHooksRule } from './no-hooks.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });

type UnmovableHookCase = {
    readonly name: string;
    readonly body: string;
    readonly reportedHooks: readonly string[];
    readonly allow: readonly string[];
};

const unmovableHooks: readonly UnmovableHookCase[] = [
    {
        name: 'keeps a generator hook',
        body: 'beforeEach(function* () { prepare(); }); it("test", () => {});',
        reportedHooks: [ 'beforeEach' ],
        allow: []
    },
    {
        name: 'keeps a hook with more than one title',
        body: 'beforeEach("first", "second", () => { prepare(); }); it("test", () => {});',
        reportedHooks: [ 'beforeEach' ],
        allow: []
    },
    {
        name: 'keeps a hook next to a test call of another interface',
        body: 'beforeEach(() => { prepare(); }); it("first", () => {}); test("second", () => {});',
        reportedHooks: [ 'beforeEach' ],
        allow: []
    },
    {
        name: 'keeps a hook that assigns a parenthesized fixture',
        body: 'let value; beforeEach(() => { (value) = make(); }); it("test", () => { check(value); });',
        reportedHooks: [ 'beforeEach' ],
        allow: []
    },
    {
        name: 'keeps a hook that assigns one of several variables declared together',
        body: 'let first, value; beforeEach(() => { value = make(); }); it("test", () => { check(first, value); });',
        reportedHooks: [ 'beforeEach' ],
        allow: []
    },
    {
        name: 'keeps a hook with a leading comment',
        body: '/* shared */ beforeEach(() => { prepare(); }); it("test", () => {});',
        reportedHooks: [ 'beforeEach' ],
        allow: []
    },
    {
        name: 'keeps a hook with a trailing comment',
        body: 'beforeEach(() => { prepare(); }); /* shared */ it("test", () => {});',
        reportedHooks: [ 'beforeEach' ],
        allow: []
    },
    {
        name: 'keeps a hook next to an allowed hook',
        body: 'beforeEach(() => { prepare(); }); afterEach(() => { clean(); }); it("test", () => {});',
        reportedHooks: [ 'beforeEach' ],
        allow: [ 'afterEach' ]
    },
    {
        name: 'keeps an asynchronous and a synchronous hook around a synchronous test',
        body: 'beforeEach(async () => { await prepare(); }); afterEach(() => { clean(); }); it("test", () => {});',
        reportedHooks: [ 'beforeEach', 'afterEach' ],
        allow: []
    },
    {
        name: 'keeps an asynchronous hook when only some tests are asynchronous',
        body: 'beforeEach(async () => { await prepare(); }); it("first", async () => {}); it("second", () => {});',
        reportedHooks: [ 'beforeEach' ],
        allow: []
    },
    {
        name: 'keeps a conditionally registered hook',
        body: 'if (enabled) { beforeEach(() => { prepare(); }); it("test", () => {}); }',
        reportedHooks: [ 'beforeEach' ],
        allow: []
    }
];

ruleTester.run('no-hooks suggestions', noHooksRule, {
    valid: [],
    invalid: [
        ...unmovableHooks.map(function ({ name, body, reportedHooks, allow }) {
            return {
                name,
                code: `describe("suite", () => { ${body} });`,
                options: [ { allow } ],
                errors: reportedHooks.map(function (hook) {
                    return { message: `Unexpected use of Mocha \`${hook}()\` hook`, suggestions: [] };
                })
            };
        }),
        {
            code:
                'describe("suite", () => { beforeEach(() => { prepare(); }); it("test", () => { return work(); }); });',
            errors: [ {
                message: 'Unexpected use of Mocha `beforeEach()` hook',
                line: 1,
                column: 27,
                endLine: 1,
                endColumn: 59,
                suggestions: [ {
                    desc: 'Inline setup and teardown in each test.',
                    output: 'describe("suite", () => {  it("test", () => { prepare(); \n return work(); \n}); });'
                } ]
            } ],
            name: 'moves setup into a test that returns a value'
        },
        {
            code: 'describe("suite", () => { beforeEach(() => {}); it("test", () => { work(); }); })',
            errors: [ {
                message: 'Unexpected use of Mocha `beforeEach()` hook',
                line: 1,
                column: 27,
                endLine: 1,
                endColumn: 47,
                suggestions: [ {
                    desc: 'Inline setup and teardown in each test.',
                    output: 'describe("suite", () => {  it("test", () => {\n work(); \n}); })'
                } ]
            } ],
            name: 'removes an empty hook without adding a terminator'
        },
        {
            code: 'describe("suite", () => { afterEach(() => { clean(); }); it("test", () => { work(); return; }); });',
            errors: [ {
                message: 'Unexpected use of Mocha `afterEach()` hook',
                line: 1,
                column: 27,
                endLine: 1,
                endColumn: 56,
                suggestions: [ {
                    desc: 'Inline setup and teardown in each test.',
                    output:
                        'describe("suite", () => {  it("test", () => {\n\ntry { work(); return; \n} finally { clean(); \n}\n}); });'
                } ]
            } ],
            name: 'wraps teardown around a test that returns without a value'
        },
        {
            code:
                'describe("suite", () => { after(() => { close(); }); afterEach(() => { clean(); }); it("test", () => { work(); }); });',
            errors: [
                {
                    message: 'Unexpected use of Mocha `after()` hook',
                    line: 1,
                    column: 27,
                    endLine: 1,
                    endColumn: 52,
                    suggestions: [ {
                        desc: 'Run suite setup and teardown in each test.',
                        output:
                            'describe("suite", () => {   it("test", () => {\n\ntry { work(); \n} finally { clean(); \n close(); \n}\n}); });'
                    } ]
                },
                {
                    message: 'Unexpected use of Mocha `afterEach()` hook',
                    line: 1,
                    column: 54,
                    endLine: 1,
                    endColumn: 83,
                    suggestions: []
                }
            ],
            name: 'moves several teardown hooks on separate lines'
        }
    ]
});
