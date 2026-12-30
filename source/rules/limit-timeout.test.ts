import assert from 'node:assert';
import { Linter } from 'eslint';
import { suite, test } from 'mocha';
import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { withInterface } from '../mocha-interface-test-cases.ts';
import { limitTimeoutRule } from './limit-timeout.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });
const unexpectedTimeout = 'Unexpected use of Mocha timeout configuration.';
const unexpectedDisabledTimeout = 'Unexpected disabled Mocha timeout.';

ruleTester.run('limit-timeout', limitTimeoutRule, {
    valid: [
        'it("works", function () {});',
        'timeout(5000);',
        'it("works", function () {}).slow(5000);',
        {
            code: 'it("works", function () {}).timeout();',
            options: [ { mode: 'max', max: 5000 } ],
            name: 'allows timeout calls without configured values'
        },
        {
            code: 'it("works", function () {}).timeout(5000);',
            options: [ { mode: 'max', max: 5000 } ],
            name: 'allows test timeout values at the maximum'
        },
        {
            code: 'describe("suite", function () { this.timeout(5000); });',
            options: [ { mode: 'max', max: 5000 } ],
            name: 'allows suite timeout values at the maximum'
        },
        {
            code: 'it("works", function () { this["timeout"](5000); });',
            options: [ { mode: 'range', min: 1, max: 5000 } ],
            name: 'allows computed timeout calls inside the configured range'
        },
        {
            code: 'it("works", function () { (() => this.timeout(5000))(); });',
            options: [ { mode: 'range', min: 1, max: 5000 } ],
            languageOptions: { ecmaVersion: 2015 },
            name: 'ignores timeout calls inside nested functions'
        },
        {
            code: 'it("works", function () { function later() { this.timeout(0); } });',
            options: [ { mode: 'disallowDisabled' } ],
            name: 'ignores disabled timeout calls inside nested functions'
        },
        {
            code: 'const configuredTimeout = 5000; it("works", function () {}).timeout(configuredTimeout);',
            options: [ { mode: 'max', max: 5000 } ],
            languageOptions: { ecmaVersion: 2015 },
            name: 'allows static timeout constants at the maximum'
        },
        {
            code: 'import { it } from "mocha"; it("works", function () {}).timeout(5000);',
            options: [ { mode: 'max', max: 5000 } ],
            languageOptions: {
                ecmaVersion: 2018,
                sourceType: 'module'
            },
            name: 'allows required test timeout values at the maximum',
            settings: { mocha: { interface: 'require' } }
        },
        {
            code: 'custom("works", function () {}).timeout(5000);',
            options: [ { mode: 'max', max: 5000 } ],
            name: 'allows custom test timeout values at the maximum',
            settings: {
                mocha: {
                    additionalCustomNames: [ { name: 'custom', type: 'testCase', interface: 'BDD' } ]
                }
            }
        },
        {
            code: 'it("works", function () { this.slow(5000); });',
            name: 'ignores other configuration calls on the Mocha context'
        },
        {
            code: 'it("works", function () {}).timeout(5000);',
            options: [ { mode: 'disallowDisabled' } ],
            name: 'allows enabled timeout values'
        },
        {
            code: 'it("works", function () {}).timeout(configuredTimeout);',
            options: [ { mode: 'range', min: 1, max: 5000 } ],
            name: 'ignores dynamic timeout values'
        },
        withInterface('TDD', {
            code: 'test("works", function () {}).timeout(5000);',
            options: [ { mode: 'range', min: 1, max: 5000 } ]
        })
    ],

    invalid: [
        {
            code: 'it("works", function () { this.slow(50).timeout(60); });',
            errors: [ { message: unexpectedTimeout, line: 1, column: 27, endLine: 1, endColumn: 52 } ],
            name: 'reports a call that is chained to another configuration call'
        },
        {
            code: 'it("works", function () {}).timeout(5000);',
            errors: [ { message: unexpectedTimeout, line: 1, column: 1, endLine: 1, endColumn: 42 } ]
        },
        {
            code: 'describe("suite", function () { this.timeout(5000); });',
            errors: [ { message: unexpectedTimeout, line: 1, column: 33, endLine: 1, endColumn: 51 } ]
        },
        {
            code: 'it("works", function () { (() => this.timeout(5000))(); });',
            languageOptions: { ecmaVersion: 2015 },
            errors: [ { message: unexpectedTimeout, line: 1, column: 34, endLine: 1, endColumn: 52 } ]
        },
        {
            code: 'it("works", function () {}).timeout(0);',
            options: [ { mode: 'disallowDisabled' } ],
            errors: [ { message: unexpectedDisabledTimeout, line: 1, column: 1, endLine: 1, endColumn: 39 } ],
            name: 'reports disabled zero timeouts'
        },
        {
            code: 'it("works", function () { this.timeout(-1); });',
            options: [ { mode: 'disallowDisabled' } ],
            errors: [ { message: unexpectedDisabledTimeout, line: 1, column: 27, endLine: 1, endColumn: 43 } ],
            name: 'reports disabled negative timeouts'
        },
        {
            code: 'const disabledTimeout = 2147483647; it("works", function () {}).timeout(disabledTimeout);',
            options: [ { mode: 'disallowDisabled' } ],
            languageOptions: { ecmaVersion: 2015 },
            errors: [ { message: unexpectedDisabledTimeout, line: 1, column: 37, endLine: 1, endColumn: 89 } ],
            name: 'reports static disabled timeout constants'
        },
        {
            code: 'it("works", function () {}).timeout(5001);',
            options: [ { mode: 'max', max: 5000 } ],
            errors: [ {
                message: 'Unexpected Mocha timeout value 5001. Maximum allowed is 5000.',
                line: 1,
                column: 1,
                endLine: 1,
                endColumn: 42,
                suggestions: [ {
                    messageId: 'useConfiguredBound',
                    output: 'it("works", function () {}).timeout(5000);'
                } ]
            } ],
            name: 'reports timeout values above the maximum'
        },
        {
            code: 'const configuredTimeout = 5001; it("works", function () {}).timeout(configuredTimeout);',
            options: [ { mode: 'max', max: 5000 } ],
            languageOptions: { ecmaVersion: 2015 },
            errors: [ {
                message: 'Unexpected Mocha timeout value 5001. Maximum allowed is 5000.',
                line: 1,
                column: 33,
                endLine: 1,
                endColumn: 87
            } ],
            name: 'reports static timeout constants above the maximum'
        },
        {
            code: 'it("works", function () {}).timeout(0);',
            options: [ { mode: 'range', min: 1, max: 5000 } ],
            errors: [ {
                message: 'Unexpected Mocha timeout value 0. Expected a value between 1 and 5000.',
                line: 1,
                column: 1,
                endLine: 1,
                endColumn: 39,
                suggestions: [ { messageId: 'useConfiguredBound', output: 'it("works", function () {}).timeout(1);' } ]
            } ],
            name: 'reports timeout values below the configured range'
        },
        {
            code: 'describe("suite", function () { this["timeout"](6000); });',
            options: [ { mode: 'range', min: 1, max: 5000 } ],
            errors: [ {
                message: 'Unexpected Mocha timeout value 6000. Expected a value between 1 and 5000.',
                line: 1,
                column: 33,
                endLine: 1,
                endColumn: 54,
                suggestions: [ {
                    messageId: 'useConfiguredBound',
                    output: 'describe("suite", function () { this["timeout"](5000); });'
                } ]
            } ],
            name: 'reports computed timeout calls above the configured range'
        },
        {
            code: 'import { it } from "mocha"; it("works", function () {}).timeout(5000);',
            languageOptions: {
                ecmaVersion: 2018,
                sourceType: 'module'
            },
            errors: [ { message: unexpectedTimeout, line: 1, column: 29, endLine: 1, endColumn: 70 } ],
            name: 'reports required test timeout calls without explicit options',
            settings: { mocha: { interface: 'require' } }
        },
        {
            code: 'custom("works", function () {}).timeout(5000);',
            errors: [ { message: unexpectedTimeout, line: 1, column: 1, endLine: 1, endColumn: 46 } ],
            name: 'reports custom test timeout calls without explicit options',
            settings: {
                mocha: {
                    additionalCustomNames: [ { name: 'custom', type: 'testCase', interface: 'BDD' } ]
                }
            }
        }
    ]
});

ruleTester.run('limit-timeout bound suggestions', limitTimeoutRule, {
    valid: [],
    invalid: [
        {
            code: 'it("works", function () {}).timeout(6000, 7000);',
            options: [ { mode: 'max', max: 5000 } ],
            errors: [ {
                message: 'Unexpected Mocha timeout value 6000. Maximum allowed is 5000.',
                line: 1,
                column: 1,
                endLine: 1,
                endColumn: 48,
                suggestions: [ {
                    messageId: 'useConfiguredBound',
                    output: 'it("works", function () {}).timeout(5000, 7000);'
                } ]
            } ],
            name: 'suggests replacing the timeout argument only'
        },
        {
            code: 'it("works", function () {}).timeout(7000 - 1);',
            options: [ { mode: 'max', max: 5000 } ],
            errors: [ {
                message: 'Unexpected Mocha timeout value 6999. Maximum allowed is 5000.',
                line: 1,
                column: 1,
                endLine: 1,
                endColumn: 46
            } ],
            name: 'reports a computed timeout without a suggestion'
        },
        {
            code: 'it("works", function () {}).timeout(-"5");',
            options: [ { mode: 'range', min: 1, max: 5000 } ],
            errors: [ {
                message: 'Unexpected Mocha timeout value -5. Expected a value between 1 and 5000.',
                line: 1,
                column: 1,
                endLine: 1,
                endColumn: 42
            } ],
            name: 'reports a negated string without a suggestion'
        },
        {
            code: 'it("works", function () {}).timeout(- /* disabled */ 5);',
            options: [ { mode: 'range', min: 1, max: 5000 } ],
            errors: [ {
                message: 'Unexpected Mocha timeout value -5. Expected a value between 1 and 5000.',
                line: 1,
                column: 1,
                endLine: 1,
                endColumn: 56
            } ],
            name: 'reports a timeout with an inner comment without a suggestion'
        },
        {
            code: 'it("works", function () {}).timeout(1e300);',
            options: [ { mode: 'max', max: 2 ** 53 } ],
            errors: [ {
                message: 'Unexpected Mocha timeout value 1e+300. Maximum allowed is 9007199254740992.',
                line: 1,
                column: 1,
                endLine: 1,
                endColumn: 43
            } ],
            name: 'reports a timeout without suggesting an unsafe integer bound'
        }
    ]
});

suite('limit-timeout', function () {
    test('accepts ranges where min and max are equal', function () {
        const linter = new Linter();
        const messages = linter.verify('it("works", function () {}).timeout(5);', {
            plugins: { 'test-plugin': { rules: { 'limit-timeout': limitTimeoutRule } } },
            languageOptions: { sourceType: 'script' },
            rules: {
                'test-plugin/limit-timeout': [ 'error', { mode: 'range', min: 5, max: 5 } ]
            }
        });

        assert.deepStrictEqual(messages, []);
    });

    test('throws when the configured range is invalid', function () {
        const linter = new Linter();

        assert.throws(
            function () {
                linter.verify('it("works", function () {}).timeout(5000);', {
                    plugins: { 'test-plugin': { rules: { 'limit-timeout': limitTimeoutRule } } },
                    languageOptions: { sourceType: 'script' },
                    rules: {
                        'test-plugin/limit-timeout': [ 'error', { mode: 'range', min: 10, max: 1 } ]
                    }
                });
            },
            { name: 'TypeError', message: /`min` must be less than or equal to `max`\./u }
        );
    });
});
