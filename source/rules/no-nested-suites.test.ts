import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { withInterface } from '../mocha-interface-test-cases.ts';
import { noNestedSuitesRule } from './no-nested-suites.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });

ruleTester.run('no-nested-suites', noNestedSuitesRule, {
    valid: [
        'describe("", function () { it(); });',
        'describe(""); describe("");',
        'it("", function () { it(); });',
        withInterface('TDD', 'suite("", function () { test(); });'),
        {
            code: 'foo("", function () { it(); });',
            name: 'allows custom suites with nested tests',
            settings: {
                mocha: {
                    additionalCustomNames: [ { name: 'foo', type: 'suite', interface: 'BDD' } ]
                }
            }
        }
    ],

    invalid: [
        {
            code: 'describe("", function () { describe(); });',
            errors: [ {
                message: 'Unexpected suite nested within another suite.',
                line: 1,
                column: 28,
                endLine: 1,
                endColumn: 38
            } ]
        },
        {
            code: 'context("", function () { describe(); });',
            errors: [ {
                message: 'Unexpected suite nested within another suite.',
                line: 1,
                column: 27,
                endLine: 1,
                endColumn: 37
            } ]
        },
        withInterface('TDD', {
            code: 'suite("", function () { suite(); });',
            errors: [ {
                message: 'Unexpected suite nested within another suite.',
                line: 1,
                column: 25
            } ]
        }),
        {
            code: 'describe("", function () { describe("", function () { describe(); }); });',
            errors: [
                {
                    message: 'Unexpected suite nested within another suite.',
                    line: 1,
                    column: 28,
                    endLine: 1,
                    endColumn: 69,
                    suggestions: [ {
                        desc: 'Move suite to the top level and keep its full title.',
                        output: 'describe("", function () {  });\ndescribe(" ", function () { describe(); });'
                    } ]
                },
                {
                    message: 'Unexpected suite nested within another suite.',
                    line: 1,
                    column: 55,
                    endLine: 1,
                    endColumn: 65
                }
            ]
        },
        {
            code: 'describe("", function () { foo(); });',
            errors: [ {
                message: 'Unexpected suite nested within another suite.',
                line: 1,
                column: 28,
                endLine: 1,
                endColumn: 33
            } ],
            name: 'reports custom suites nested inside suites',
            settings: {
                mocha: {
                    additionalCustomNames: [ { name: 'foo', type: 'suite', interface: 'BDD' } ]
                }
            }
        },
        {
            code: 'describe("outer", () => { describe("middle", () => { describe("inner", () => {}); }); });',
            errors: [
                {
                    message: 'Unexpected suite nested within another suite.',
                    line: 1,
                    column: 27,
                    endLine: 1,
                    endColumn: 85,
                    suggestions: [ {
                        desc: 'Move suite to the top level and keep its full title.',
                        output:
                            'describe("outer", () => {  });\ndescribe("outer middle", () => { describe("inner", () => {}); });'
                    } ]
                },
                {
                    message: 'Unexpected suite nested within another suite.',
                    line: 1,
                    column: 54,
                    endLine: 1,
                    endColumn: 81,
                    suggestions: [ {
                        desc: 'Move suite to the top level and keep its full title.',
                        output:
                            'describe("outer", () => { describe("middle", () => {  }); });\ndescribe("outer middle inner", () => {});'
                    } ]
                }
            ],
            name: 'moves nested suites after the outermost suite and joins all titles'
        },
        {
            code: 'xdescribe("outer", () => { describe("inner", () => {}); });',
            errors: [ {
                message: 'Unexpected suite nested within another suite.',
                line: 1,
                column: 28,
                endLine: 1,
                endColumn: 55,
                suggestions: []
            } ],
            name: 'keeps a suite inside a skipped suite'
        },
        {
            code: 'describe("outer", () => { xdescribe("inner", () => {}); });',
            errors: [ {
                message: 'Unexpected suite nested within another suite.',
                line: 1,
                column: 27,
                endLine: 1,
                endColumn: 55,
                suggestions: [ {
                    desc: 'Move suite to the top level and keep its full title.',
                    output: 'describe("outer", () => {  });\nxdescribe("outer inner", () => {});'
                } ]
            } ],
            name: 'moves a skipped suite out of a suite that runs'
        },
        {
            code: 'describe("outer", () => { register(() => { describe("inner", () => {}); }); });',
            errors: [ {
                message: 'Unexpected suite nested within another suite.',
                line: 1,
                column: 44,
                endLine: 1,
                endColumn: 71,
                suggestions: []
            } ],
            name: 'keeps a suite registered by a callback within the outer suite'
        },
        {
            code: 'setup(() => { describe("inner", () => {}); });',
            errors: [ {
                message: 'Unexpected suite nested within another suite.',
                line: 1,
                column: 15,
                endLine: 1,
                endColumn: 42,
                suggestions: []
            } ],
            name: 'keeps a suite nested in an untitled custom suite',
            settings: {
                mocha: { additionalCustomNames: [ { name: 'setup', type: 'suite', interface: 'BDD' } ] }
            }
        }
    ]
});
