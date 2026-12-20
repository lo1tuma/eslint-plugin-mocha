import { suite, test } from 'mocha';
import { checkRuleEdits, checkSuggestionBoundary } from './mocha-suggestion.test-support.ts';

suite('Mocha registration edits', function () {
    suite('no-hooks directive prologues', function () {
        test('preserves test directives when inlining setup', function () {
            checkSuggestionBoundary(
                'no-hooks',
                'describe("suite", () => { beforeEach(() => { prepare(); }); it("test", function () { "use strict"; work(); }); });',
                {
                    description: 'Inline setup and teardown in each test.',
                    output:
                        'describe("suite", () => {  it("test", function () { "use strict";\n prepare(); \n work(); \n}); });'
                },
                { languageOptions: { sourceType: 'script' } }
            );
        });

        test('preserves test directives when inlining teardown', function () {
            checkSuggestionBoundary(
                'no-hooks',
                'describe("suite", () => { afterEach(() => { clean(); }); it("test", function () { "use strict"; work(); }); });',
                {
                    description: 'Inline setup and teardown in each test.',
                    output:
                        'describe("suite", () => {  it("test", function () { "use strict";\n\ntry { work(); \n} finally { clean(); \n}\n}); });'
                },
                { languageOptions: { sourceType: 'script' } }
            );
        });
    });

    suite('no-hooks', function () {
        test('preserves setup phase order while localizing fixtures', function () {
            checkRuleEdits(
                'no-hooks',
                "describe('suite', function () { let first; let second; beforeEach(() => { first = one(); }); before(() => { second = two(); });  it('test', function () { work(); }); });",
                [
                    {
                        messageId: 'unexpectedHook',
                        line: 1,
                        column: 56,
                        fix: null,
                        suggestions: [ {
                            description: 'Run suite setup and teardown in each test.',
                            output:
                                "describe('suite', function () {      it('test', function () { const second = two(); \n const first = one(); \n work(); \n}); });"
                        } ]
                    },
                    { messageId: 'unexpectedHook', line: 1, column: 94, fix: null, suggestions: [] }
                ],
                {}
            );
        });

        test('leaves direct eval in its original hook', function () {
            checkRuleEdits(
                'no-hooks',
                "describe('suite', function () { beforeEach(() => { consume(eval(\"check()\")); }); it('test', function () { work(); }); });",
                [
                    { messageId: 'unexpectedHook', line: 1, column: 33, fix: null, suggestions: [] }
                ],
                {}
            );
        });

        test('leaves a callback-less hook unchanged', function () {
            checkRuleEdits(
                'no-hooks',
                "describe('suite', function () { beforeEach(); it(); });",
                [
                    { messageId: 'unexpectedHook', line: 1, column: 33, fix: null, suggestions: [] }
                ],
                {}
            );
        });

        test('leaves a computed test title unchanged', function () {
            checkRuleEdits(
                'no-hooks',
                "describe('suite', function () { beforeEach(() => {}); it(label, () => {}); });",
                [
                    { messageId: 'unexpectedHook', line: 1, column: 33, fix: null, suggestions: [] }
                ],
                {}
            );
        });

        test('leaves a fixture declaration annotated with a comment', function () {
            checkRuleEdits(
                'no-hooks',
                "describe('suite', function () { let fixture /* keep */;beforeEach(() => { fixture = setup(); });it('test', function () { check(fixture); }); });",
                [
                    { messageId: 'unexpectedHook', line: 1, column: 56, fix: null, suggestions: [] }
                ],
                {}
            );
        });

        test('leaves setup in hooks when one test shadows a referenced variable', function () {
            checkRuleEdits(
                'no-hooks',
                "describe('suite', function () { let fixture;beforeEach(() => { fixture; });it('test', function () { check(fixture); });it('test', function () { const fixture = own(); check(fixture); }); });",
                [
                    { messageId: 'unexpectedHook', line: 1, column: 45, fix: null, suggestions: [] }
                ],
                {}
            );
        });

        test('leaves a hook referencing new.target unchanged', function () {
            checkRuleEdits(
                'no-hooks',
                "describe('suite', function () { beforeEach(() => { consume(new.target); }); it('test', function () { work(); }); });",
                [
                    { messageId: 'unexpectedHook', line: 1, column: 33, fix: null, suggestions: [] }
                ],
                {}
            );
        });

        test('leaves a hook containing a nested arrow unchanged', function () {
            checkRuleEdits(
                'no-hooks',
                "describe('suite', function () { beforeEach(() => { consume((() => this)()); }); it('test', function () { work(); }); });",
                [
                    { messageId: 'unexpectedHook', line: 1, column: 33, fix: null, suggestions: [] }
                ],
                {}
            );
        });

        test('leaves a hook containing a nested regular function unchanged', function () {
            checkRuleEdits(
                'no-hooks',
                "describe('suite', function () { beforeEach(() => { consume(function () { return this; }); }); it('test', function () { work(); }); });",
                [
                    { messageId: 'unexpectedHook', line: 1, column: 33, fix: null, suggestions: [] }
                ],
                {}
            );
        });
    });

    suite('no-top-level-tests', function () {
        test('wraps top-level tests on either side of an intervening statement separately', function () {
            checkRuleEdits(
                'no-top-level-tests',
                'it("one", function () {}); let row; it("two", function () {});',
                [
                    {
                        messageId: 'unexpectedTopLevelTest',
                        line: 1,
                        column: 1,
                        fix: null,
                        suggestions: [ {
                            description: 'Wrap these tests in a suite.',
                            output:
                                'describe("tests", function () {\nit("one", function () {});\n}); let row; it("two", function () {});'
                        } ]
                    },
                    {
                        messageId: 'unexpectedTopLevelTest',
                        line: 1,
                        column: 37,
                        fix: null,
                        suggestions: [ {
                            description: 'Wrap these tests in a suite.',
                            output:
                                'it("one", function () {}); let row; describe("tests", function () {\nit("two", function () {});\n});'
                        } ]
                    }
                ],
                {}
            );
        });

        test('wraps adjacent top-level tests in one edit', function () {
            checkRuleEdits(
                'no-top-level-tests',
                'it("one", function () {}); it("two", function () {});',
                [
                    {
                        messageId: 'unexpectedTopLevelTest',
                        line: 1,
                        column: 1,
                        fix: null,
                        suggestions: [ {
                            description: 'Wrap these tests in a suite.',
                            output:
                                'describe("tests", function () {\nit("one", function () {}); it("two", function () {});\n});'
                        } ]
                    },
                    { messageId: 'unexpectedTopLevelTest', line: 1, column: 28, fix: null, suggestions: [] }
                ],
                {}
            );
        });

        test('uses the imported suite alias in a wrapper', function () {
            checkRuleEdits(
                'no-top-level-tests',
                'import {suite as group, describe, it} from "mocha"; it("one", () => {});',
                [
                    {
                        messageId: 'unexpectedTopLevelTest',
                        line: 1,
                        column: 53,
                        fix: null,
                        suggestions: [ {
                            description: 'Wrap these tests in a suite.',
                            output:
                                'import {suite as group, describe, it} from "mocha"; group("tests", function () {\nit("one", () => {});\n});'
                        } ]
                    }
                ],
                { settings: { mocha: { interface: 'require' } } }
            );
        });
    });

    suite('consistent-structure', function () {
        test('reorders a test after a suite without crossing a setup statement', function () {
            checkSuggestionBoundary(
                'consistent-structure',
                "describe('outer', function () { describe('inner', () => {}); it('test', () => {}); prepare(); describe('later', () => {}); });",
                {
                    description: 'Reorder Mocha declarations.',
                    output:
                        "describe('outer', function () { it('test', () => {});\ndescribe('inner', () => {}); prepare(); describe('later', () => {}); });"
                },
                { rules: { 'mocha/consistent-structure': [ 'error', { order: 'hooks-tests-suites' } ] } }
            );
        });

        test('leaves a callback reference in a suite with mixed children', function () {
            checkRuleEdits(
                'consistent-structure',
                'describe(\'suite\', function () { it("test", work); describe("inner", function () {}); });',
                [
                    { messageId: 'unexpectedMixedTestsAndSuites', line: 1, column: 51, fix: null, suggestions: [] }
                ],
                { rules: { 'mocha/consistent-structure': [ 'error', { disallowMixedTestsAndSuites: true } ] } }
            );
        });

        test('keeps trailing hook comments with the reordered hook', function () {
            checkRuleEdits(
                'consistent-structure',
                "describe('suite', function () { beforeEach(() => {}); // note\n before(function () {}); });",
                [
                    {
                        messageId: 'unexpectedHookOrder',
                        line: 2,
                        column: 2,
                        fix: null,
                        suggestions: [ {
                            description: 'Reorder Mocha declarations.',
                            output:
                                "describe('suite', function () { before(function () {});\nbeforeEach(() => {}); // note\n });"
                        } ]
                    }
                ],
                { rules: { 'mocha/consistent-structure': [ 'error', { hookOrder: 'setup-teardown' } ] } }
            );
        });
    });

    suite('no-setup-in-suite', function () {
        test('terminates moved setup before a parenthesized test expression', function () {
            checkSuggestionBoundary(
                'no-setup-in-suite',
                'describe("suite", () => {\nsetup()\nit("test", () => {\n(function () { work(); })();\n});\n});',
                {
                    description: 'Move setup into each test.',
                    output:
                        'describe("suite", () => {\n\nit("test", () => {\nsetup();\n\n(function () { work(); })();\n});\n});'
                },
                {}
            );
        });

        test('leaves a var fixture declaration in the suite', function () {
            checkRuleEdits(
                'no-setup-in-suite',
                'describe(\'suite\', function () { var fixture = setup();it("a", () => { check(fixture); }); it("b", () => { check(fixture); }); });',
                [
                    { messageId: 'unexpectedFunctionCall', line: 1, column: 47, fix: null, suggestions: [] }
                ],
                {}
            );
        });

        test('inserts setup after the test directive prologue', function () {
            checkSuggestionBoundary(
                'no-setup-in-suite',
                'describe("suite", () => { setup(); it("test", function () { "custom"; "use strict"; work(); }); });',
                {
                    description: 'Move setup into each test.',
                    output:
                        'describe("suite", () => {  it("test", function () { "custom"; "use strict";\nsetup();\n work(); }); });'
                },
                { languageOptions: { sourceType: 'script' } }
            );
        });

        test('localizes a fixture used by both tests', function () {
            checkRuleEdits(
                'no-setup-in-suite',
                'describe(\'suite\', function () { const fixture = setup();it("a", () => { check(fixture); }); it("b", () => { check(fixture); }); });',
                [
                    {
                        messageId: 'unexpectedFunctionCall',
                        line: 1,
                        column: 49,
                        fix: null,
                        suggestions: [ {
                            description: 'Move setup into each test.',
                            output:
                                'describe(\'suite\', function () { it("a", () => {\nconst fixture = setup();\n check(fixture); }); it("b", () => {\nconst fixture = setup();\n check(fixture); }); });'
                        } ]
                    }
                ],
                {}
            );
        });

        test('ignores variables declared after a setup expression when checking its bindings', function () {
            checkRuleEdits(
                'no-setup-in-suite',
                'describe(\'suite\', function () { setup();it("a", () => { check(fixture); }); it("b", () => { const fixture = own(); check(fixture); }); });',
                [
                    {
                        messageId: 'unexpectedFunctionCall',
                        line: 1,
                        column: 33,
                        fix: null,
                        suggestions: [ {
                            description: 'Move setup into each test.',
                            output:
                                'describe(\'suite\', function () { it("a", () => {\nsetup();\n check(fixture); }); it("b", () => {\nsetup();\n const fixture = own(); check(fixture); }); });'
                        } ]
                    }
                ],
                {}
            );
        });

        test('localizes setup in a specify test', function () {
            checkRuleEdits(
                'no-setup-in-suite',
                'describe(\'suite\', function () { setup();specify("a", () => { const fixture = own(); check(fixture); }); });',
                [
                    {
                        messageId: 'unexpectedFunctionCall',
                        line: 1,
                        column: 33,
                        fix: null,
                        suggestions: [ {
                            description: 'Move setup into each test.',
                            output:
                                'describe(\'suite\', function () { specify("a", () => {\nsetup();\n const fixture = own(); check(fixture); }); });'
                        } ]
                    }
                ],
                {}
            );
        });
    });

    suite('no-root-hooks', function () {
        test('inserts root hooks after a semicolonless suite directive', function () {
            checkSuggestionBoundary(
                'no-root-hooks',
                'before(() => {}); describe("suite", function () { "use strict"\nit("test", () => {}); });',
                {
                    description: 'Scope these hooks to this file’s suite.',
                    output:
                        ' describe("suite", function () { "use strict";\nbefore(() => {});\n\nit("test", () => {}); });'
                },
                { languageOptions: { sourceType: 'script' } }
            );
        });

        test('leaves a root hook when the suite has no callback', function () {
            checkRuleEdits(
                'no-root-hooks',
                'before(() => {}); describe();',
                [
                    { messageId: 'unexpectedRootHook', line: 1, column: 1, fix: null, suggestions: [] }
                ],
                {}
            );
        });

        test('leaves a root hook when the suite callback has an expression body', function () {
            checkRuleEdits(
                'no-root-hooks',
                'before(setup); describe("suite", () => 1);',
                [
                    { messageId: 'unexpectedRootHook', line: 1, column: 1, fix: null, suggestions: [] }
                ],
                {}
            );
        });
    });

    suite('no-hooks fixture assignments', function () {
        test('leaves a parenthesized assignment unchanged', function () {
            checkSuggestionBoundary(
                'no-hooks',
                "describe('suite', () => { let fixture; beforeEach(() => { (fixture = make()); }); it('works', () => { check(fixture); }); });",
                null,
                {}
            );
        });

        test('leaves a fixture assigned in teardown unchanged', function () {
            checkSuggestionBoundary(
                'no-hooks',
                "describe('suite', () => { let fixture; beforeEach(() => { prepare(); }); afterEach(() => { fixture = make(); }); it('works', () => { check(fixture); }); });",
                null,
                {}
            );
        });
    });
});
