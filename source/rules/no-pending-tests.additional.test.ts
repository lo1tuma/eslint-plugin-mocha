import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { noPendingTestsRule } from './no-pending-tests.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });

ruleTester.run('no-pending-tests', noPendingTestsRule, {
    valid: [
        'it(first + second)',
        'it("a" - title)',
        'it(1 + title)',
        'it("should run", callback)',
        'it("should run", ...callbacks)',
        'it(title, undefined)',
        'it(title, null)',
        'it("should run", !callback)',
        'it("should run", 1)'
    ],

    invalid: [
        {
            code: 'it(`is pending`)',
            errors: [ { message: 'Unexpected pending mocha test.', line: 1, column: 1, endLine: 1, endColumn: 17 } ],
            name: 'reports a pending test with a template literal title'
        },
        {
            code: 'it("is " + state)',
            errors: [ { message: 'Unexpected pending mocha test.', line: 1, column: 1, endLine: 1, endColumn: 18 } ],
            name: 'reports a pending test with a title that starts with a string'
        },
        {
            code: 'it(count + 1 + " is pending")',
            errors: [ { message: 'Unexpected pending mocha test.', line: 1, column: 1, endLine: 1, endColumn: 30 } ],
            name: 'reports a pending test with a title that ends with a string'
        },
        {
            code: 'it("is pending", undefined)',
            errors: [ { message: 'Unexpected pending mocha test.', line: 1, column: 1, endLine: 1, endColumn: 28 } ],
            name: 'reports a pending test with an undefined callback'
        },
        {
            code: 'it("is pending", null)',
            errors: [ { message: 'Unexpected pending mocha test.', line: 1, column: 1, endLine: 1, endColumn: 23 } ],
            name: 'reports a pending test with a null callback'
        },
        {
            code: 'it("is pending", void 0)',
            errors: [ { message: 'Unexpected pending mocha test.', line: 1, column: 1, endLine: 1, endColumn: 25 } ],
            name: 'reports a pending test with a void callback'
        },
        {
            code: 'it(404)',
            errors: [ { message: 'Unexpected pending mocha test.', line: 1, column: 1, endLine: 1, endColumn: 8 } ],
            name: 'reports a pending test with a title that is not a string'
        },
        {
            code: 'xit("works", function() {})',
            languageOptions: { globals: { it: 'readonly', xit: 'readonly' } },
            errors: [ {
                message: 'Unexpected pending mocha test.',
                line: 1,
                column: 1,
                endLine: 1,
                endColumn: 4,
                suggestions: [ { messageId: 'removePendingModifier', output: 'it("works", function() {})' } ]
            } ],
            name: 'suggests activating a pending test declared as a configured global'
        },
        {
            code: 'something();\n/* first */ /* second */\nit.skip("works", function() {})',
            options: [ { allowSkippedWithComment: true } ],
            errors: [ {
                message: 'Unexpected skipped mocha test without a preceding comment.',
                line: 3,
                column: 4,
                endLine: 3,
                endColumn: 8,
                suggestions: [ {
                    messageId: 'removePendingModifier',
                    output: 'something();\n/* first */ /* second */\nit("works", function() {})'
                } ]
            } ],
            name: 'requires the accepted comment to stand alone on its line'
        }
    ]
});
