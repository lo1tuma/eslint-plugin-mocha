import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { noExportsRule } from './no-exports.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });
const expectedErrorMessage = 'Unexpected export from a test file';

ruleTester.run('no-exports', noExportsRule, {
    valid: [
        'describe(function() {});',
        'context(function() {});',
        'suite(function() {});',
        'before(function() {});',
        'beforeEach(function() {});',
        'after(function() {});',
        'afterEach(function() {});',
        'it("", function() {});',
        'test("", function() {});',
        'specify("", function() {});',
        {
            code: 'describe(function () {})',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' }
        },
        {
            code: 'it("", function () {})',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' }
        },
        {
            code: 'beforeEach(function () {})',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' }
        },
        {
            code: 'export default "foo"; export const bar = "foo";',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' },
            name: 'allows exports in a file without Mocha calls'
        }
    ],

    invalid: [
        {
            code: 'describe(function() {}); export default "foo"',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' },
            errors: [ {
                message: expectedErrorMessage,
                column: 26,
                line: 1,
                endLine: 1,
                endColumn: 46
            } ]
        },
        {
            code: 'describe(function() {}); export const bar = "foo";',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' },
            errors: [ {
                message: expectedErrorMessage,
                column: 26,
                line: 1,
                suggestions: [ {
                    messageId: 'removeExportKeyword',
                    output: 'describe(function() {}); const bar = "foo";'
                } ],
                endLine: 1,
                endColumn: 51
            } ]
        },
        {
            code: 'describe(function() {}); let foo; export { foo }',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' },
            errors: [ {
                message: expectedErrorMessage,
                column: 35,
                line: 1,
                suggestions: [ {
                    messageId: 'removeExportStatement',
                    output: 'describe(function() {}); let foo; '
                } ],
                endLine: 1,
                endColumn: 49
            } ]
        },
        {
            code: 'describe(function() {}); let foo; export { foo as bar }',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' },
            errors: [ {
                message: expectedErrorMessage,
                column: 35,
                line: 1,
                suggestions: [ {
                    messageId: 'removeExportStatement',
                    output: 'describe(function() {}); let foo; '
                } ],
                endLine: 1,
                endColumn: 56
            } ]
        },
        {
            code: 'describe(function() {}); export * from "./foo"',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' },
            errors: [ {
                message: expectedErrorMessage,
                column: 26,
                line: 1,
                endLine: 1,
                endColumn: 47
            } ]
        },
        {
            code: 'describe(function() {}); export { bar } from "./foo"',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' },
            errors: [ {
                message: expectedErrorMessage,
                column: 26,
                line: 1,
                endLine: 1,
                endColumn: 53
            } ]
        },
        {
            code: 'describe(function() {}); export default function foo() {}',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' },
            errors: [ {
                message: expectedErrorMessage,
                column: 26,
                line: 1,
                suggestions: [ {
                    messageId: 'removeExportKeyword',
                    output: 'describe(function() {}); function foo() {}'
                } ],
                endLine: 1,
                endColumn: 58
            } ]
        },
        {
            code: 'describe(function() {}); export default function() {}',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' },
            errors: [ {
                message: expectedErrorMessage,
                column: 26,
                line: 1,
                endLine: 1,
                endColumn: 54
            } ]
        },
        {
            code: 'it("", function() {}); export default "foo"',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' },
            errors: [ {
                message: expectedErrorMessage,
                column: 24,
                line: 1,
                endLine: 1,
                endColumn: 44
            } ]
        },
        {
            code: 'it("", function() {}); export const bar = "foo";',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' },
            errors: [ {
                message: expectedErrorMessage,
                column: 24,
                line: 1,
                suggestions: [ {
                    messageId: 'removeExportKeyword',
                    output: 'it("", function() {}); const bar = "foo";'
                } ],
                endLine: 1,
                endColumn: 49
            } ]
        },
        {
            code: 'it("", function() {}); let foo; export { foo }',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' },
            errors: [ {
                message: expectedErrorMessage,
                column: 33,
                line: 1,
                suggestions: [ {
                    messageId: 'removeExportStatement',
                    output: 'it("", function() {}); let foo; '
                } ],
                endLine: 1,
                endColumn: 47
            } ]
        },
        {
            code: 'it("", function() {}); let foo; export { foo as bar }',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' },
            errors: [ {
                message: expectedErrorMessage,
                column: 33,
                line: 1,
                suggestions: [ {
                    messageId: 'removeExportStatement',
                    output: 'it("", function() {}); let foo; '
                } ],
                endLine: 1,
                endColumn: 54
            } ]
        },
        {
            code: 'it("", function() {}); export * from "./foo"',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' },
            errors: [ {
                message: expectedErrorMessage,
                column: 24,
                line: 1,
                endLine: 1,
                endColumn: 45
            } ]
        },
        {
            code: 'it("", function() {}); export { bar } from "./foo"',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' },
            errors: [ {
                message: expectedErrorMessage,
                column: 24,
                line: 1,
                endLine: 1,
                endColumn: 51
            } ]
        },
        {
            code: 'beforeEach(function() {}); export default "foo"',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' },
            errors: [ {
                message: expectedErrorMessage,
                column: 28,
                line: 1,
                endLine: 1,
                endColumn: 48
            } ]
        },
        {
            code: 'beforeEach(function() {}); export const bar = "foo";',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' },
            errors: [ {
                message: expectedErrorMessage,
                column: 28,
                line: 1,
                suggestions: [ {
                    messageId: 'removeExportKeyword',
                    output: 'beforeEach(function() {}); const bar = "foo";'
                } ],
                endLine: 1,
                endColumn: 53
            } ]
        },
        {
            code: 'beforeEach(function() {}); let foo; export { foo }',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' },
            errors: [ {
                message: expectedErrorMessage,
                column: 37,
                line: 1,
                suggestions: [ {
                    messageId: 'removeExportStatement',
                    output: 'beforeEach(function() {}); let foo; '
                } ],
                endLine: 1,
                endColumn: 51
            } ]
        },
        {
            code: 'beforeEach(function() {}); let foo; export { foo as bar }',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' },
            errors: [ {
                message: expectedErrorMessage,
                column: 37,
                line: 1,
                suggestions: [ {
                    messageId: 'removeExportStatement',
                    output: 'beforeEach(function() {}); let foo; '
                } ],
                endLine: 1,
                endColumn: 58
            } ]
        },
        {
            code: 'beforeEach(function() {}); export * from "./foo"',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' },
            errors: [ {
                message: expectedErrorMessage,
                column: 28,
                line: 1,
                endLine: 1,
                endColumn: 49
            } ]
        },
        {
            code: 'beforeEach(function() {}); export { bar } from "./foo"',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' },
            errors: [ {
                message: expectedErrorMessage,
                column: 28,
                line: 1,
                endLine: 1,
                endColumn: 55
            } ]
        },
        {
            code: 'it("", function() {}); export default class Foo {}',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' },
            errors: [ {
                message: expectedErrorMessage,
                column: 24,
                line: 1,
                suggestions: [ {
                    messageId: 'removeExportKeyword',
                    output: 'it("", function() {}); class Foo {}'
                } ],
                endLine: 1,
                endColumn: 51
            } ],
            name: 'suggests keeping a named default class as a declaration'
        },
        {
            code: 'it("", function() {}); export \t const bar = "foo";',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' },
            errors: [ {
                message: expectedErrorMessage,
                column: 24,
                line: 1,
                endLine: 1,
                endColumn: 51,
                suggestions: [ {
                    messageId: 'removeExportKeyword',
                    output: 'it("", function() {}); const bar = "foo";'
                } ]
            } ],
            name: 'removes all spaces and tabs after the export keyword'
        },
        {
            code: 'it("", function() {}); export/* kept */ const bar = "foo";',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' },
            errors: [ {
                message: expectedErrorMessage,
                column: 24,
                line: 1,
                endLine: 1,
                endColumn: 59,
                suggestions: [ {
                    messageId: 'removeExportKeyword',
                    output: 'it("", function() {}); /* kept */ const bar = "foo";'
                } ]
            } ],
            name: 'keeps a comment directly after the export keyword'
        },
        {
            code: 'it("", function() {}); let foo; export { /* kept */ foo }',
            languageOptions: { ecmaVersion: 2019, sourceType: 'module' },
            errors: [ { message: expectedErrorMessage, column: 33, line: 1, endLine: 1, endColumn: 58 } ],
            name: 'offers no suggestion for an export list that contains a comment'
        }
    ]
});
