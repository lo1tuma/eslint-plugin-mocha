import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { noTopLevelTestsRule } from '../rules/no-top-level-tests.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });
const requireInterface = {
    languageOptions: { sourceType: 'module' },
    settings: { mocha: { interface: 'require' } }
} as const;
const message = 'Unexpected top-level mocha test.';

ruleTester.run('Mocha references inside other expressions', noTopLevelTestsRule, {
    valid: [
        {
            code: 'wrap(it)("works", function () {});',
            name: 'ignores calls of a function that received a Mocha function'
        },
        {
            code: 'import { it } from "mocha"; wrap(it).only("works", function () {});',
            ...requireInterface,
            name: 'ignores methods of a result that was computed from a Mocha function'
        },
        {
            code: 'import { it } from "mocha"; new it().only("works", function () {});',
            ...requireInterface,
            name: 'ignores methods of an object constructed with a Mocha function'
        },
        {
            code: 'const key = it; this[key]()("works", function () {});',
            name: 'ignores methods selected by an alias of a Mocha function'
        }
    ],
    invalid: [
        {
            code: 'registry[it("works", function () {})];',
            errors: [ { message, line: 1, column: 10, endLine: 1, endColumn: 37 } ],
            name: 'reports a test registered inside a computed member'
        },
        {
            code: 'new (it("works", function () {}))();',
            errors: [ { message, line: 1, column: 6, endLine: 1, endColumn: 33 } ],
            name: 'reports a test registered as a constructor'
        }
    ]
});
