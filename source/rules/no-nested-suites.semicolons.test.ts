import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { noNestedSuitesRule } from './no-nested-suites.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });

ruleTester.run('no-nested-suites semicolons in suggestions', noNestedSuitesRule, {
    valid: [],
    invalid: [
        {
            code: 'describe("outer", () => {\nrun()\ndescribe("inner", () => {});\n[ 1 ].forEach(run);\n});',
            errors: [ {
                message: 'Unexpected suite nested within another suite.',
                line: 3,
                column: 1,
                endLine: 3,
                endColumn: 28,
                suggestions: [ {
                    desc: 'Move suite to the top level and keep its full title.',
                    output:
                        'describe("outer", () => {\nrun()\n;\n[ 1 ].forEach(run);\n});\ndescribe("outer inner", () => {});'
                } ]
            } ],
            name: 'separates the statements around the moved suite'
        },
        {
            code: 'describe("outer", () => {\nrun()\ndescribe("inner", () => {});\nrun();\n});',
            errors: [ {
                message: 'Unexpected suite nested within another suite.',
                line: 3,
                column: 1,
                endLine: 3,
                endColumn: 28,
                suggestions: [ {
                    desc: 'Move suite to the top level and keep its full title.',
                    output: 'describe("outer", () => {\nrun()\n\nrun();\n});\ndescribe("outer inner", () => {});'
                } ]
            } ],
            name: 'adds no semicolon before a statement that starts with a name'
        },
        {
            code: 'describe("outer", () => {\nrun()\ndescribe("inner", () => {});\n\'a(b\'.trim();\n});',
            errors: [ {
                message: 'Unexpected suite nested within another suite.',
                line: 3,
                column: 1,
                endLine: 3,
                endColumn: 28,
                suggestions: [ {
                    desc: 'Move suite to the top level and keep its full title.',
                    output:
                        'describe("outer", () => {\nrun()\n\n\'a(b\'.trim();\n});\ndescribe("outer inner", () => {});'
                } ]
            } ],
            name: 'adds no semicolon before a statement that starts with a string'
        },
        {
            code: 'describe("outer", () => {\nrun();\ndescribe("inner", () => {});\n[ 1 ].forEach(run);\n});',
            errors: [ {
                message: 'Unexpected suite nested within another suite.',
                line: 3,
                column: 1,
                endLine: 3,
                endColumn: 28,
                suggestions: [ {
                    desc: 'Move suite to the top level and keep its full title.',
                    output:
                        'describe("outer", () => {\nrun();\n\n[ 1 ].forEach(run);\n});\ndescribe("outer inner", () => {});'
                } ]
            } ],
            name: 'adds no semicolon when the previous statement ends with one'
        },
        {
            code: 'describe("outer", () => {\ndescribe("inner", () => {});\n[ 1 ].forEach(run);\n});',
            errors: [ {
                message: 'Unexpected suite nested within another suite.',
                line: 2,
                column: 1,
                endLine: 2,
                endColumn: 28,
                suggestions: [ {
                    desc: 'Move suite to the top level and keep its full title.',
                    output: 'describe("outer", () => {\n\n[ 1 ].forEach(run);\n});\ndescribe("outer inner", () => {});'
                } ]
            } ],
            name: 'adds no semicolon when the moved suite was the first statement'
        }
    ]
});
