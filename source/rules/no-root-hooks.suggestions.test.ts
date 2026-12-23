import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { noRootHooksRule } from './no-root-hooks.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });

ruleTester.run('no-root-hooks suggestions', noRootHooksRule, {
    valid: [],
    invalid: [
        {
            code: 'before(() => {}); after(() => {}); describe("suite", function () { it("test", () => {}); });',
            errors: [
                {
                    message: 'Unexpected use of Mocha `before()` hook outside of a test suite',
                    line: 1,
                    column: 1,
                    endLine: 1,
                    endColumn: 17,
                    suggestions: [ {
                        messageId: 'scopeRootHooks',
                        output:
                            '  describe("suite", function () {\nbefore(() => {});\nafter(() => {});\n it("test", () => {}); });'
                    } ]
                },
                {
                    message: 'Unexpected use of Mocha `after()` hook outside of a test suite',
                    line: 1,
                    column: 19,
                    endLine: 1,
                    endColumn: 34,
                    suggestions: []
                }
            ],
            name: 'offers one edit that moves all root hooks into the suite'
        },
        {
            code: 'before(() => {}); describe("suite", function () { describe("nested", function () {}); });',
            errors: [ {
                message: 'Unexpected use of Mocha `before()` hook outside of a test suite',
                line: 1,
                column: 1,
                endLine: 1,
                endColumn: 17,
                suggestions: [ {
                    messageId: 'scopeRootHooks',
                    output:
                        ' describe("suite", function () {\nbefore(() => {});\n describe("nested", function () {}); });'
                } ]
            } ],
            name: 'moves a root hook into the only top-level suite when it contains nested suites'
        },
        {
            code: 'before(() => {}); describe("suite", function () {}); it("root", () => {});',
            errors: [ {
                message: 'Unexpected use of Mocha `before()` hook outside of a test suite',
                line: 1,
                column: 1,
                endLine: 1,
                endColumn: 17,
                suggestions: []
            } ],
            name: 'keeps root hooks that also apply to a root test'
        },
        {
            code: 'before(() => {}); prepareContexts(() => {}); describe("suite", function () {});',
            errors: [
                {
                    message: 'Unexpected use of Mocha `before()` hook outside of a test suite',
                    line: 1,
                    column: 1,
                    endLine: 1,
                    endColumn: 17,
                    suggestions: []
                },
                {
                    message: 'Unexpected use of Mocha `prepareContexts()` hook outside of a test suite',
                    line: 1,
                    column: 19,
                    endLine: 1,
                    endColumn: 44,
                    suggestions: []
                }
            ],
            name: 'keeps root hooks next to a custom root hook',
            settings: {
                mocha: { additionalCustomNames: [ { name: 'prepareContexts', type: 'hook', interface: 'BDD' } ] }
            }
        },
        {
            code: 'suite(() => {}); describe("suite", function () {});',
            errors: [ {
                message: 'Unexpected use of Mocha `suite()` hook outside of a test suite',
                line: 1,
                column: 1,
                endLine: 1,
                endColumn: 16,
                suggestions: []
            } ],
            name: 'keeps a custom root hook named like a suite of another interface',
            settings: {
                mocha: { additionalCustomNames: [ { name: 'suite', type: 'hook', interface: 'BDD' } ] }
            }
        },
        {
            code: 'before(() => { check(shared); }); describe("suite", function shared() {});',
            languageOptions: { globals: { shared: 'readonly' } },
            errors: [ {
                message: 'Unexpected use of Mocha `before()` hook outside of a test suite',
                line: 1,
                column: 1,
                endLine: 1,
                endColumn: 33,
                suggestions: []
            } ],
            name: 'keeps a root hook that reads a global shadowed by the suite callback name'
        },
        {
            code: 'before(() => { prepare(); }); after(() => { clean(); }); describe("suite", function clean() {});',
            errors: [
                {
                    message: 'Unexpected use of Mocha `before()` hook outside of a test suite',
                    line: 1,
                    column: 1,
                    endLine: 1,
                    endColumn: 29,
                    suggestions: []
                },
                {
                    message: 'Unexpected use of Mocha `after()` hook outside of a test suite',
                    line: 1,
                    column: 31,
                    endLine: 1,
                    endColumn: 56,
                    suggestions: []
                }
            ],
            name: 'keeps all root hooks when one of them would change its bindings'
        }
    ]
});
