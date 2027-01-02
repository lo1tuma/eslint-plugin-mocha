import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { consistentInterfaceRule } from './consistent-interface.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'module' } });

ruleTester.run('consistent-interface semicolons in fixes', consistentInterfaceRule, {
    valid: [],
    invalid: [
        {
            code: "run()\nimport { it } from 'mocha';\n[ 1 ].forEach(run);\nit('a', fn);",
            output: "run()\n;[ 1 ].forEach(run);\nit('a', fn);",
            errors: [ {
                message: 'Unexpected use of require interface instead of global BDD',
                line: 2,
                column: 10,
                endLine: 2,
                endColumn: 12
            } ],
            name: 'separates the statements around the import'
        },
        {
            code: "import { it } from 'mocha';\n[ 1 ].forEach(run);\nit('a', fn);",
            output: "[ 1 ].forEach(run);\nit('a', fn);",
            errors: [ {
                message: 'Unexpected use of require interface instead of global BDD',
                line: 1,
                column: 10,
                endLine: 1,
                endColumn: 12
            } ],
            name: 'adds no semicolon when the import was the first statement'
        }
    ]
});
