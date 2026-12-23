import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { consistentStructureRule } from './consistent-structure.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });
const entityOrder = [ { order: 'hooks-tests-suites' } ];
const uniqueHooks = [ { disallowDuplicateHooks: true } ];

ruleTester.run('consistent-structure reordering suggestions', consistentStructureRule, {
    valid: [],
    invalid: [
        {
            code:
                'describe("suite", function () { describe("child", function () {}); it("test", function () {}); before(function () {}); });',
            options: entityOrder,
            errors: [
                {
                    messageId: 'unexpectedTestAfterSuite',
                    line: 1,
                    column: 68,
                    endLine: 1,
                    endColumn: 94,
                    suggestions: [ {
                        desc: 'Reorder Mocha declarations.',
                        output:
                            'describe("suite", function () { before(function () {});\nit("test", function () {});\ndescribe("child", function () {}); });'
                    } ]
                },
                { messageId: 'unexpectedHookAfterSuite', line: 1, column: 96, endLine: 1, endColumn: 118 }
            ],
            name: 'offers the reordering only for the first order violation of a suite'
        },
        {
            code:
                'describe("suite", function () { it("one", function () {}); before(setup); it("two", function () {}); beforeEach(function () {}); });',
            options: entityOrder,
            errors: [
                { messageId: 'unexpectedHookAfterTest', line: 1, column: 60, endLine: 1, endColumn: 73 },
                {
                    messageId: 'unexpectedHookAfterTest',
                    line: 1,
                    column: 102,
                    endLine: 1,
                    endColumn: 128,
                    suggestions: [ {
                        desc: 'Reorder Mocha declarations.',
                        output:
                            'describe("suite", function () { it("one", function () {}); before(setup); beforeEach(function () {});\nit("two", function () {}); });'
                    } ]
                }
            ],
            name: 'offers the reordering for a later violation when the first one cannot be fixed'
        },
        {
            code:
                'describe("suite", function () { describe("child", function () {}); fixture = make(); it("test", function () {}); before(function () {}); });',
            options: entityOrder,
            errors: [
                {
                    messageId: 'unexpectedTestAfterSuite',
                    line: 1,
                    column: 86,
                    endLine: 1,
                    endColumn: 112,
                    suggestions: [ {
                        desc: 'Reorder Mocha declarations.',
                        output:
                            'describe("suite", function () { describe("child", function () {}); fixture = make(); before(function () {});\nit("test", function () {}); });'
                    } ]
                },
                { messageId: 'unexpectedHookAfterSuite', line: 1, column: 114, endLine: 1, endColumn: 136 }
            ],
            name: 'reorders only the declarations after an unrelated statement'
        },
        {
            code: 'describe("suite", function () { it("test", function () {}); before(function () {}); });',
            options: entityOrder,
            languageOptions: { globals: { before: 'readonly', describe: 'readonly', it: 'readonly' } },
            errors: [ {
                messageId: 'unexpectedHookAfterTest',
                line: 1,
                column: 61,
                endLine: 1,
                endColumn: 83,
                suggestions: [ {
                    desc: 'Reorder Mocha declarations.',
                    output: 'describe("suite", function () { before(function () {});\nit("test", function () {}); });'
                } ]
            } ],
            name: 'reorders Mocha functions that are configured as globals'
        },
        {
            code: 'describe("suite", function () { it("test", function () {}); before(label, function () {}); });',
            options: entityOrder,
            errors: [ {
                messageId: 'unexpectedHookAfterTest',
                line: 1,
                column: 61,
                endLine: 1,
                endColumn: 90,
                suggestions: [ {
                    desc: 'Reorder Mocha declarations.',
                    output:
                        'describe("suite", function () { before(label, function () {});\nit("test", function () {}); });'
                } ]
            } ],
            name: 'reorders a hook with a dynamic title'
        },
        {
            code:
                'describe("suite", function () { afterEach(function () {}); work(function () {}); beforeEach(function () {}); });',
            options: [ { hookOrder: 'setup-teardown' } ],
            errors: [ { messageId: 'unexpectedHookOrder', line: 1, column: 82, endLine: 1, endColumn: 108 } ],
            name: 'offers no reordering across an unrelated call with a callback'
        },
        {
            code:
                'describe("suite", function () {\nit("test", function () {}); /* slow */\nbefore(function () {});\n});',
            options: entityOrder,
            errors: [ {
                messageId: 'unexpectedHookAfterTest',
                line: 3,
                column: 1,
                endLine: 3,
                endColumn: 23,
                suggestions: [ {
                    desc: 'Reorder Mocha declarations.',
                    output:
                        'describe("suite", function () {\nbefore(function () {});\nit("test", function () {}); /* slow */\n});'
                } ]
            } ],
            name: 'adds no line break after a trailing block comment'
        },
        {
            code:
                'describe("suite", function () {\nit("test", function () {});\n// prepare\nbefore(function () {});\n});',
            options: entityOrder,
            errors: [ {
                messageId: 'unexpectedHookAfterTest',
                line: 4,
                column: 1,
                endLine: 4,
                endColumn: 23,
                suggestions: [ {
                    desc: 'Reorder Mocha declarations.',
                    output:
                        'describe("suite", function () {\n// prepare\nbefore(function () {});\nit("test", function () {});\n});'
                } ]
            } ],
            name: 'moves a leading line comment without adding a line break after the last declaration'
        }
    ]
});

ruleTester.run('consistent-structure grouping suggestions', consistentStructureRule, {
    valid: [],
    invalid: [
        {
            code:
                'describe("suite", function () { it("test", function () {}); fixture = make(); describe("child", function () {}); });',
            options: [ { disallowMixedTestsAndSuites: true } ],
            errors: [ { messageId: 'unexpectedMixedTestsAndSuites', line: 1, column: 79, endLine: 1, endColumn: 112 } ],
            name: 'offers no grouping when no test is next to the reported suite'
        }
    ]
});

ruleTester.run('consistent-structure combining suggestions', consistentStructureRule, {
    valid: [],
    invalid: [
        {
            code: 'describe("suite", function () { before(setup); before(setup); });',
            options: uniqueHooks,
            errors: [ { messageId: 'unexpectedDuplicateHook', line: 1, column: 48, endLine: 1, endColumn: 61 } ],
            name: 'offers no combination for hooks with a referenced callback'
        },
        {
            code:
                'describe("suite", function () { before(function () { if (ready) { return; } prepare(); }); before(function () {}); });',
            options: uniqueHooks,
            errors: [ { messageId: 'unexpectedDuplicateHook', line: 1, column: 92, endLine: 1, endColumn: 114 } ],
            name: 'offers no combination for a hook that can return early'
        },
        {
            code: 'describe("suite", function () {\nbefore(function () {});\nbefore(function () {}); // prepare\n});',
            options: uniqueHooks,
            errors: [ { messageId: 'unexpectedDuplicateHook', line: 3, column: 1, endLine: 3, endColumn: 23 } ],
            name: 'offers no combination when a comment follows the later hook'
        },
        {
            code: 'describe("suite", function () { before("one", function () {}); before("two", function () {}); });',
            options: uniqueHooks,
            errors: [ { messageId: 'unexpectedDuplicateHook', line: 1, column: 64, endLine: 1, endColumn: 93 } ],
            name: 'offers no combination for hooks with a title'
        }
    ]
});
