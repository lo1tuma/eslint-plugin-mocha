import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { noExportsRule } from './no-exports.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'module' } });

ruleTester.run('no-exports semicolons in suggestions', noExportsRule, {
    valid: [],
    invalid: [
        {
            code: "it('a', fn)\nexport {};\n[ 1 ].forEach(run)",
            errors: [ {
                message: 'Unexpected export from a test file',
                line: 2,
                column: 1,
                endLine: 2,
                endColumn: 11,
                suggestions: [ { messageId: 'removeExportStatement', output: "it('a', fn)\n;\n[ 1 ].forEach(run)" } ]
            } ],
            name: 'separates the statements around the export'
        },
        {
            code: "it('a', fn);\nexport {};\n[ 1 ].forEach(run)",
            errors: [ {
                message: 'Unexpected export from a test file',
                line: 2,
                column: 1,
                endLine: 2,
                endColumn: 11,
                suggestions: [ { messageId: 'removeExportStatement', output: "it('a', fn);\n\n[ 1 ].forEach(run)" } ]
            } ],
            name: 'adds no semicolon when the previous statement ends with one'
        },
        {
            code: "it('a', fn)\nexport {};\nrun()",
            errors: [ {
                message: 'Unexpected export from a test file',
                line: 2,
                column: 1,
                endLine: 2,
                endColumn: 11,
                suggestions: [ { messageId: 'removeExportStatement', output: "it('a', fn)\n\nrun()" } ]
            } ],
            name: 'adds no semicolon before a statement that starts with a name'
        },
        {
            code: "export {};\n[ 1 ].forEach(run);\nit('a', fn)",
            errors: [ {
                message: 'Unexpected export from a test file',
                line: 1,
                column: 1,
                endLine: 1,
                endColumn: 11,
                suggestions: [ { messageId: 'removeExportStatement', output: "\n[ 1 ].forEach(run);\nit('a', fn)" } ]
            } ],
            name: 'adds no semicolon when the export was the first statement'
        },
        {
            code: "it('a', fn)\nexport {};",
            errors: [ {
                message: 'Unexpected export from a test file',
                line: 2,
                column: 1,
                endLine: 2,
                endColumn: 11,
                suggestions: [ { messageId: 'removeExportStatement', output: "it('a', fn)\n" } ]
            } ],
            name: 'adds no semicolon when the export was the last statement'
        }
    ]
});
