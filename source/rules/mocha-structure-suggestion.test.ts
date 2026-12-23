import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { noNestedTestsRule } from './no-nested-tests.ts';
import { noSetupInSuiteRule } from './no-setup-in-suite.ts';
import { noTopLevelTestsRule } from './no-top-level-tests.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });

ruleTester.run('no-top-level-tests wrapping', noTopLevelTestsRule, {
    valid: [],
    invalid: [
        {
            code: 'it("test", options, function () {});',
            errors: [ { messageId: 'unexpectedTopLevelTest', line: 1, column: 1, endLine: 1, endColumn: 36 } ],
            name: 'offers no suggestion for a test with an additional argument'
        },
        {
            code: 'it(1, function () {});',
            errors: [ { messageId: 'unexpectedTopLevelTest', line: 1, column: 1, endLine: 1, endColumn: 22 } ],
            name: 'offers no suggestion for a test with a numeric title'
        },
        {
            code: 'export default it("test", function () {});',
            languageOptions: { sourceType: 'module' },
            errors: [ { messageId: 'unexpectedTopLevelTest', line: 1, column: 16, endLine: 1, endColumn: 42 } ],
            name: 'offers no suggestion for an exported test'
        }
    ]
});

ruleTester.run('no-nested-tests hoisting', noNestedTestsRule, {
    valid: [],
    invalid: [
        {
            code: 'it("outer", function () { it("inner", () => { use(arguments); }); });',
            errors: [ { messageId: 'testNestedInTest', line: 1, column: 27, endLine: 1, endColumn: 65 } ],
            name: 'offers no suggestion for a test that uses the arguments of the outer test'
        }
    ]
});

ruleTester.run('no-setup-in-suite insertion', noSetupInSuiteRule, {
    valid: [],
    invalid: [
        {
            code: 'describe("suite", function () { prepare(); it("test", function () { 42; work(); }); });',
            errors: [ {
                messageId: 'unexpectedFunctionCall',
                line: 1,
                column: 33,
                endLine: 1,
                endColumn: 40,
                suggestions: [ {
                    desc: 'Move setup into each test.',
                    output:
                        'describe("suite", function () {  it("test", function () {\nprepare();\n 42; work(); }); });'
                } ]
            } ],
            name: 'inserts setup before a leading numeric literal'
        },
        {
            code: 'describe("suite", function () { prepare(); it("test", function () { ("use strict"); work(); }); });',
            errors: [ {
                messageId: 'unexpectedFunctionCall',
                line: 1,
                column: 33,
                endLine: 1,
                endColumn: 40,
                suggestions: [ {
                    desc: 'Move setup into each test.',
                    output:
                        'describe("suite", function () {  it("test", function () {\nprepare();\n ("use strict"); work(); }); });'
                } ]
            } ],
            name: 'inserts setup before a parenthesized string that is not a directive'
        }
    ]
});
