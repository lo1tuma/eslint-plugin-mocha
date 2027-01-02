import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { consistentStructureRule } from './consistent-structure.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });

ruleTester.run('consistent-structure semicolons in suggestions', consistentStructureRule, {
    valid: [],
    invalid: [
        {
            code:
                'describe("", function () {\nit("", function () {})\nbefore(function () {})\n;[ 1 ].forEach(run)\n});',
            options: [ { order: 'hooks-tests-suites' } ],
            errors: [ {
                message: 'Unexpected hook after a test case.',
                line: 3,
                column: 1,
                endLine: 3,
                endColumn: 23,
                suggestions: [ {
                    desc: 'Reorder Mocha declarations.',
                    output:
                        'describe("", function () {\nbefore(function () {})\n;\nit("", function () {});[ 1 ].forEach(run)\n});'
                } ]
            } ],
            name: 'separates the last statement from a following array'
        },
        {
            code:
                'describe("", function () {\nit("", function () {})\nbefore(function () {});\n(function () {})()\n});',
            options: [ { order: 'hooks-tests-suites' } ],
            errors: [ {
                message: 'Unexpected hook after a test case.',
                line: 3,
                column: 1,
                endLine: 3,
                endColumn: 23,
                suggestions: [ {
                    desc: 'Reorder Mocha declarations.',
                    output:
                        'describe("", function () {\nbefore(function () {});\nit("", function () {});\n(function () {})()\n});'
                } ]
            } ],
            name: 'separates the last statement from a following parenthesis'
        },
        {
            code:
                'describe("", function () {\nit("", function () {})\nbefore(function () {}); // note\n[ 1 ].forEach(run)\n});',
            options: [ { order: 'hooks-tests-suites' } ],
            errors: [ {
                message: 'Unexpected hook after a test case.',
                line: 3,
                column: 1,
                endLine: 3,
                endColumn: 23,
                suggestions: [ {
                    desc: 'Reorder Mocha declarations.',
                    output:
                        'describe("", function () {\nbefore(function () {}); // note\nit("", function () {});\n[ 1 ].forEach(run)\n});'
                } ]
            } ],
            name: 'adds the semicolon when a comment follows the moved statement'
        },
        {
            code: 'describe("", function () {\nit("", function () {})\nbefore(function () {})\nrun()\n});',
            options: [ { order: 'hooks-tests-suites' } ],
            errors: [ {
                message: 'Unexpected hook after a test case.',
                line: 3,
                column: 1,
                endLine: 3,
                endColumn: 23,
                suggestions: [ {
                    desc: 'Reorder Mocha declarations.',
                    output: 'describe("", function () {\nbefore(function () {})\nit("", function () {})\nrun()\n});'
                } ]
            } ],
            name: 'adds no semicolon when the last statement had none'
        },
        {
            code:
                'describe("", function () {\nit("", function () {}) // test\nbefore(function () {});\n[ 1 ].forEach(run)\n});',
            options: [ { order: 'hooks-tests-suites' } ],
            errors: [ {
                message: 'Unexpected hook after a test case.',
                line: 3,
                column: 1,
                endLine: 3,
                endColumn: 23,
                suggestions: [ {
                    desc: 'Reorder Mocha declarations.',
                    output:
                        'describe("", function () {\nbefore(function () {});\nit("", function () {}); // test\n\n[ 1 ].forEach(run)\n});'
                } ]
            } ],
            name: 'adds the semicolon before a comment of the moved statement'
        },
        {
            code:
                'describe("", function () {\nbefore(function () {})\nbefore(function () {});\n[ 1 ].forEach(run)\n});',
            options: [ { disallowDuplicateHooks: true } ],
            errors: [ {
                message: 'Unexpected use of duplicate Mocha `before()` hook',
                line: 3,
                column: 1,
                endLine: 3,
                endColumn: 23,
                suggestions: [ {
                    desc: 'Combine consecutive hooks.',
                    output: 'describe("", function () {\nbefore(function () {\n{}\n{}\n});\n\n[ 1 ].forEach(run)\n});'
                } ]
            } ],
            name: 'separates combined hooks from a following array'
        },
        {
            code:
                'describe("", function () {\nbefore(function () {});\nbefore(function () {});\n[ 1 ].forEach(run)\n});',
            options: [ { disallowDuplicateHooks: true } ],
            errors: [ {
                message: 'Unexpected use of duplicate Mocha `before()` hook',
                line: 3,
                column: 1,
                endLine: 3,
                endColumn: 23,
                suggestions: [ {
                    desc: 'Combine consecutive hooks.',
                    output: 'describe("", function () {\nbefore(function () {\n{}\n{}\n});\n\n[ 1 ].forEach(run)\n});'
                } ]
            } ],
            name: 'adds no second semicolon to combined hooks'
        },
        {
            code: 'describe("", function () {\nbefore(function () {})\nbefore(function () {})\nrun()\n});',
            options: [ { disallowDuplicateHooks: true } ],
            errors: [ {
                message: 'Unexpected use of duplicate Mocha `before()` hook',
                line: 3,
                column: 1,
                endLine: 3,
                endColumn: 23,
                suggestions: [ {
                    desc: 'Combine consecutive hooks.',
                    output: 'describe("", function () {\nbefore(function () {\n{}\n{}\n})\n\nrun()\n});'
                } ]
            } ],
            name: 'adds no semicolon to combined hooks when there was none'
        }
    ]
});
