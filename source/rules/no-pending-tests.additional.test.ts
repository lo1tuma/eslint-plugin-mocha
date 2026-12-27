import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { noPendingTestsRule } from './no-pending-tests.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });

ruleTester.run('no-pending-tests', noPendingTestsRule, {
    valid: [],

    invalid: [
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
