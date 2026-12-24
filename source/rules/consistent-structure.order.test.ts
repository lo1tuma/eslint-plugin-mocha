import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { consistentStructureRule } from './consistent-structure.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });

ruleTester.run('consistent-structure entity order', consistentStructureRule, {
    valid: [
        {
            code: 'describe(function() { it(function() {}); it(function() {}); });',
            options: [ { order: 'hooks-tests-suites', disallowMixedTestsAndSuites: true } ],
            name: 'allows several tests in a suite'
        }
    ],
    invalid: [
        {
            code: 'describe(function() { before(function() {}); it(function() {}); beforeEach(function() {}); });',
            options: [ { order: 'hooks-tests-suites' } ],
            errors: [ { messageId: 'unexpectedHookAfterTest', line: 1, column: 65, endLine: 1, endColumn: 90 } ],
            name: 'reports a hook after a test when the suite starts with a hook'
        },
        {
            code: 'describe(function() { describe(() => work()); it(function() {}); });',
            options: [ { order: 'hooks-tests-suites' } ],
            errors: [ { messageId: 'unexpectedTestAfterSuite', line: 1, column: 47, endLine: 1, endColumn: 64 } ],
            name: 'reports a test after a child suite with an expression body'
        }
    ]
});
