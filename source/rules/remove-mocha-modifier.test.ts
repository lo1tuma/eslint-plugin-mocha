import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { noExclusiveTestsRule } from './no-exclusive-tests.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });

ruleTester.run('no-exclusive-tests modifier removal', noExclusiveTestsRule, {
    valid: [],
    invalid: [
        {
            code: 'it[`only`]("test", function () {});',
            errors: [ { messageId: 'unexpectedExclusiveTest', line: 1, column: 4, endLine: 1, endColumn: 10 } ],
            name: 'offers no suggestion for a modifier in a template literal'
        }
    ]
});
