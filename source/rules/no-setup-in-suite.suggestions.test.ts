import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { noSetupInSuiteRule } from './no-setup-in-suite.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });

type UnmovableSetupCase = {
    readonly name: string;
    readonly code: string;
    readonly reportedColumns: readonly number[];
};

const unmovableSetups: readonly UnmovableSetupCase[] = [
    {
        name: 'keeps a destructured fixture',
        code: 'describe("suite", () => { const { value } = setup(); it("test", () => { check(value); }); });',
        reportedColumns: [ 45 ]
    },
    {
        name: 'keeps a declaration with several fixtures',
        code:
            'describe("suite", () => { const first = 1, value = setup(); it("test", () => { check(first, value); }); });',
        reportedColumns: [ 52 ]
    },
    {
        name: 'keeps setup in the condition of a control statement',
        code: 'describe("suite", () => { if (setup()) {} it("test", () => {}); });',
        reportedColumns: [ 31 ]
    },
    {
        name: 'keeps setup with a leading comment',
        code: 'describe("suite", () => { /* shared */ setup(); it("test", () => {}); });',
        reportedColumns: [ 40 ]
    },
    {
        name: 'keeps setup with a trailing comment',
        code: 'describe("suite", () => { setup(); /* shared */ it("test", () => {}); });',
        reportedColumns: [ 27 ]
    },
    {
        name: 'keeps conditional setup next to a conditional test',
        code: 'describe("suite", () => { if (enabled) { setup(); it("test", () => {}); } });',
        reportedColumns: [ 42 ]
    },
    {
        name: 'keeps setup when one of the tests has a dynamic title',
        code: 'describe("suite", () => { setup(); it("first", () => {}); it(title, () => {}); });',
        reportedColumns: [ 27 ]
    },
    {
        name: 'keeps setup next to an unknown registration',
        code: 'describe("suite", () => { setup(); register("first", () => {}); it("second", () => {}); });',
        reportedColumns: [ 27, 36 ]
    },
    {
        name: 'keeps setup next to an expression that registers nothing',
        code: 'describe("suite", () => { setup(); shared; it("test", () => {}); });',
        reportedColumns: [ 27 ]
    },
    {
        name: 'keeps setup when the suite callback shadows the test function',
        code: 'describe("suite", function (it) { setup(); it("test", () => {}); });',
        reportedColumns: [ 35, 44 ]
    },
    {
        name: 'keeps setup that evaluates code in the suite scope',
        code: 'describe("suite", () => { setup(eval("shared")); it("test", () => {}); });',
        reportedColumns: [ 27, 33 ]
    },
    {
        name: 'keeps setup that reads the arguments of the suite callback',
        code: 'describe("suite", function () { setup(arguments); it("test", () => {}); });',
        reportedColumns: [ 33 ]
    },
    {
        name: 'keeps setup when one of the tests shadows a referenced variable',
        code:
            'describe("suite", () => { setup(shared); it("first", () => {}); it("second", () => { const shared = 1; }); });',
        reportedColumns: [ 27 ]
    },
    {
        name: 'keeps a fixture that a test reads outside of its body',
        code: 'describe("suite", () => { const value = setup(); it("test", (input = value) => { check(input); }); });',
        reportedColumns: [ 41 ]
    },
    {
        name: 'keeps a fixture when one of the tests declares the same name',
        code:
            'describe("suite", () => { const value = setup(); it("first", () => { check(value); }); it("second", () => { const value = 1; }); });',
        reportedColumns: [ 41 ]
    }
];

ruleTester.run('no-setup-in-suite suggestions', noSetupInSuiteRule, {
    valid: [],
    invalid: unmovableSetups.map(function ({ name, code, reportedColumns }) {
        return {
            name,
            code,
            errors: reportedColumns.map(function (column) {
                return { message: 'Unexpected function call in suite block.', line: 1, column, suggestions: [] };
            })
        };
    })
});
