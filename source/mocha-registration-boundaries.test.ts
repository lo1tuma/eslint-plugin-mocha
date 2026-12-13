import { suite, test } from 'mocha';
import { checkRuleEdits } from './mocha-suggestion.test-support.ts';

suite('Mocha registration boundaries', function () {
    suite('consistent-structure', function () {
        test('leaves duplicate hooks that access arguments', function () {
            checkRuleEdits(
                'consistent-structure',
                "describe('suite', function () { beforeEach(() => { consume(arguments[0]); }); beforeEach(() => { cleanup(); }); });",
                [
                    { messageId: 'unexpectedDuplicateHook', line: 1, column: 79, fix: null, suggestions: [] }
                ],
                { rules: { 'mocha/consistent-structure': [ 'error', { disallowDuplicateHooks: true } ] } }
            );
        });

        test('leaves duplicate hooks that call eval', function () {
            checkRuleEdits(
                'consistent-structure',
                'describe(\'suite\', function () { beforeEach(() => { consume(eval("check()")); }); beforeEach(() => { cleanup(); }); });',
                [
                    { messageId: 'unexpectedDuplicateHook', line: 1, column: 82, fix: null, suggestions: [] }
                ],
                { rules: { 'mocha/consistent-structure': [ 'error', { disallowDuplicateHooks: true } ] } }
            );
        });

        test('leaves duplicate hooks that access super', function () {
            checkRuleEdits(
                'consistent-structure',
                "const obj = { run() { describe('suite', () => { beforeEach(() => { consume(super.before()); }); beforeEach(() => { cleanup(); }); }); } };",
                [
                    { messageId: 'unexpectedDuplicateHook', line: 1, column: 97, fix: null, suggestions: [] }
                ],
                { rules: { 'mocha/consistent-structure': [ 'error', { disallowDuplicateHooks: true } ] } }
            );
        });

        test('leaves duplicate hooks that access new.target', function () {
            checkRuleEdits(
                'consistent-structure',
                "describe('suite', function () { beforeEach(() => { consume(new.target); }); beforeEach(() => { cleanup(); }); });",
                [
                    { messageId: 'unexpectedDuplicateHook', line: 1, column: 77, fix: null, suggestions: [] }
                ],
                { rules: { 'mocha/consistent-structure': [ 'error', { disallowDuplicateHooks: true } ] } }
            );
        });
    });

    suite('no-hooks', function () {
        test('leaves hook arguments in their original function', function () {
            checkRuleEdits(
                'no-hooks',
                'describe(\'suite\', function () { beforeEach(()=>{ use(arguments); });it("case",()=>{}); });',
                [
                    { messageId: 'unexpectedHook', line: 1, column: 33, fix: null, suggestions: [] }
                ],
                {}
            );
        });

        test('keeps a hook that accesses super in its original scope', function () {
            checkRuleEdits(
                'no-hooks',
                "const obj = { run() { describe('suite', () => { beforeEach(() => { consume(super.before()); }); it('test', () => {}); }); } };",
                [
                    { messageId: 'unexpectedHook', line: 1, column: 49, fix: null, suggestions: [] }
                ],
                {}
            );
        });
    });

    suite('no-nested-tests', function () {
        test('moves local references with their declaration', function () {
            checkRuleEdits(
                'no-nested-tests',
                'it("outer", function () { const local = read(); it("child", () => { let local; local = read(); }); });',
                [
                    {
                        messageId: 'testNestedInTest',
                        line: 1,
                        column: 49,
                        fix: null,
                        suggestions: [ {
                            description: 'Register outside the test or hook.',
                            output:
                                'it("outer", function () { const local = read();  });\nit("child", () => { let local; local = read(); });'
                        } ]
                    }
                ],
                {}
            );
        });
    });

    suite('no-top-level-tests', function () {
        test('leaves a following comment outside the wrapper', function () {
            checkRuleEdits(
                'no-top-level-tests',
                'it("some", () => {});\n// after',
                [
                    {
                        messageId: 'unexpectedTopLevelTest',
                        line: 1,
                        column: 1,
                        fix: null,
                        suggestions: [ {
                            description: 'Wrap these tests in a suite.',
                            output: 'describe("tests", function () {\nit("some", () => {});\n});\n// after'
                        } ]
                    }
                ],
                {}
            );
        });

        test('moves the leading comment into the suite', function () {
            checkRuleEdits(
                'no-top-level-tests',
                '// before\nit("some", () => {});',
                [
                    {
                        messageId: 'unexpectedTopLevelTest',
                        line: 2,
                        column: 1,
                        fix: null,
                        suggestions: [ {
                            description: 'Wrap these tests in a suite.',
                            output: 'describe("tests", function () {\n// before\nit("some", () => {});\n});'
                        } ]
                    }
                ],
                {}
            );
        });

        test('leaves a default import outside the wrapper selection', function () {
            checkRuleEdits(
                'no-top-level-tests',
                'import other, { test } from "mocha";test("test", () => {});',
                [
                    { messageId: 'unexpectedTopLevelTest', line: 1, column: 37, fix: null, suggestions: [] }
                ],
                { settings: { mocha: { interface: 'require' } } }
            );
        });

        test('leaves an unrelated import outside the wrapper selection', function () {
            checkRuleEdits(
                'no-top-level-tests',
                'import { test } from "mocha"; import { suite as chosen } from "other";test("test", () => {});',
                [
                    { messageId: 'unexpectedTopLevelTest', line: 1, column: 71, fix: null, suggestions: [] }
                ],
                { settings: { mocha: { interface: 'require' } } }
            );
        });
    });

    suite('no-setup-in-suite', function () {
        test('offers one edit per setup statement with several diagnostics', function () {
            checkRuleEdits(
                'no-setup-in-suite',
                'describe(\'suite\', function () { grab().clean();it("test", () => {}); });',
                [
                    {
                        messageId: 'unexpectedFunctionCall',
                        line: 1,
                        column: 33,
                        fix: null,
                        suggestions: [ {
                            description: 'Move setup into each test.',
                            output: 'describe(\'suite\', function () { it("test", () => {\ngrab().clean();\n}); });'
                        } ]
                    },
                    { messageId: 'unexpectedMemberExpression', line: 1, column: 33, fix: null, suggestions: [] },
                    { messageId: 'unexpectedFunctionCall', line: 1, column: 33, fix: null, suggestions: [] }
                ],
                {}
            );
        });

        test('moves setup inside a TDD test', function () {
            checkRuleEdits(
                'no-setup-in-suite',
                'suite(\'suite\', () => { clear(); test("test", () => { work(fixture); }); });',
                [
                    {
                        messageId: 'unexpectedFunctionCall',
                        line: 1,
                        column: 24,
                        fix: null,
                        suggestions: [ {
                            description: 'Move setup into each test.',
                            output: 'suite(\'suite\', () => {  test("test", () => {\nclear();\n work(fixture); }); });'
                        } ]
                    }
                ],
                { settings: { mocha: { interface: 'TDD' } } }
            );
        });
    });
});
