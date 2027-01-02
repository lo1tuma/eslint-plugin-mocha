import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { noRootHooksRule } from './no-root-hooks.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });

ruleTester.run('no-root-hooks semicolons in suggestions', noRootHooksRule, {
    valid: [],
    invalid: [
        {
            code: "before(() => {})\ndescribe('a', () => {\n[ 1 ].forEach(run);\n});",
            errors: [ {
                message: 'Unexpected use of Mocha `before()` hook outside of a test suite',
                line: 1,
                column: 1,
                endLine: 1,
                endColumn: 17,
                suggestions: [ {
                    messageId: 'scopeRootHooks',
                    output: "\ndescribe('a', () => {\nbefore(() => {});\n\n[ 1 ].forEach(run);\n});"
                } ]
            } ],
            name: 'separates the moved hook from a following array'
        },
        {
            code: "before(() => {})\ndescribe('a', () => {[ 1 ].forEach(run);\n});",
            errors: [ {
                message: 'Unexpected use of Mocha `before()` hook outside of a test suite',
                line: 1,
                column: 1,
                endLine: 1,
                endColumn: 17,
                suggestions: [ {
                    messageId: 'scopeRootHooks',
                    output: "\ndescribe('a', () => {\nbefore(() => {});\n[ 1 ].forEach(run);\n});"
                } ]
            } ],
            name: 'separates the moved hook from an array right after the brace'
        },
        {
            code: "before(() => {})\ndescribe('a', () => {\n'use strict';\n[ 1 ].forEach(run);\n});",
            errors: [ {
                message: 'Unexpected use of Mocha `before()` hook outside of a test suite',
                line: 1,
                column: 1,
                endLine: 1,
                endColumn: 17,
                suggestions: [ {
                    messageId: 'scopeRootHooks',
                    output: "\ndescribe('a', () => {\n'use strict';\nbefore(() => {});\n\n[ 1 ].forEach(run);\n});"
                } ]
            } ],
            name: 'separates the moved hook from an array after a directive'
        },
        {
            code: "before(() => {}) // note\ndescribe('a', () => {\n[ 1 ].forEach(run);\n});",
            errors: [ {
                message: 'Unexpected use of Mocha `before()` hook outside of a test suite',
                line: 1,
                column: 1,
                endLine: 1,
                endColumn: 17,
                suggestions: [ {
                    messageId: 'scopeRootHooks',
                    output: "\ndescribe('a', () => {\nbefore(() => {}); // note\n\n[ 1 ].forEach(run);\n});"
                } ]
            } ],
            name: 'adds the semicolon before a comment of the moved hook'
        },
        {
            code: "before(() => {});\ndescribe('a', () => {\n[ 1 ].forEach(run);\n});",
            errors: [ {
                message: 'Unexpected use of Mocha `before()` hook outside of a test suite',
                line: 1,
                column: 1,
                endLine: 1,
                endColumn: 17,
                suggestions: [ {
                    messageId: 'scopeRootHooks',
                    output: "\ndescribe('a', () => {\nbefore(() => {});\n\n[ 1 ].forEach(run);\n});"
                } ]
            } ],
            name: 'adds no second semicolon to the moved hook'
        },
        {
            code: "before(() => {})\ndescribe('a', () => {\nrun();\n});",
            errors: [ {
                message: 'Unexpected use of Mocha `before()` hook outside of a test suite',
                line: 1,
                column: 1,
                endLine: 1,
                endColumn: 17,
                suggestions: [ {
                    messageId: 'scopeRootHooks',
                    output: "\ndescribe('a', () => {\nbefore(() => {})\n\nrun();\n});"
                } ]
            } ],
            name: 'adds no semicolon before a statement that starts with a name'
        },
        {
            code: "before(() => {})\nafter(() => {})\ndescribe('a', () => {\n[ 1 ].forEach(run);\n});",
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
                            "\n\ndescribe('a', () => {\nbefore(() => {})\nafter(() => {});\n\n[ 1 ].forEach(run);\n});"
                    } ]
                },
                {
                    message: 'Unexpected use of Mocha `after()` hook outside of a test suite',
                    line: 2,
                    column: 1,
                    endLine: 2,
                    endColumn: 16,
                    suggestions: []
                }
            ],
            name: 'adds a semicolon only to the last moved hook'
        }
    ]
});
