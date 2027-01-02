import assert from 'node:assert';
import { suite, test } from 'mocha';
import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { withInterface } from '../mocha-interface-test-cases.ts';
import { validTestTitleRule } from './valid-test-title.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });

ruleTester.run('valid-test-title', validTestTitleRule, {
    valid: [
        'it("should respond to GET", function() { });',
        'it("should do something");',
        'specify("should respond to GET", function() { });',
        'specify("should do something");',
        withInterface('TDD', 'test("should respond to GET", function() { });'),
        withInterface('TDD', 'test("should do something");'),
        'it();',
        'specify();',
        withInterface('TDD', 'test();'),
        withInterface('TDD', {
            options: [ { pattern: 'test' } ],
            code: 'test("this is a test", function () { });'
        }),
        {
            code: 'someFunction("should do something", function () { });',
            options: [ { pattern: '^should' } ],
            name: 'accepts custom test titles matching the configured pattern',
            settings: {
                mocha: {
                    additionalCustomNames: [ { name: 'someFunction', type: 'testCase', interface: 'BDD' } ]
                }
            }
        },
        {
            code: 'someFunction("should do something", function () { });',
            options: [ { pattern: '^should', message: 'some error message' } ],
            name: 'accepts custom test titles when a custom message is configured',
            settings: {
                mocha: {
                    additionalCustomNames: [ { name: 'someFunction', type: 'testCase', interface: 'BDD' } ]
                }
            }
        },
        'someOtherFunction();',
        {
            code: 'it(`should work with template strings`, function () {});',
            languageOptions: { ecmaVersion: 2017 }
        },
        {
            code: 'it(foo`work with template strings`, function () {});',
            languageOptions: { ecmaVersion: 2019 }
        },
        {
            code: [ 'it(`', '{foo} work with template strings`, function () {});' ].join('$'),
            languageOptions: { ecmaVersion: 2019 }
        }
    ],

    invalid: [
        {
            code: 'it("a", function () {});',
            options: [ { pattern: 'required', message: '' } ],
            errors: [
                { message: 'Invalid "it()" description found.', line: 1, column: 1, endLine: 1, endColumn: 24 }
            ],
            name: 'uses the default message when the configured message is empty'
        },
        {
            code: 'it("does something", function() { });',
            errors: [
                { message: 'Invalid "it()" description found.', line: 1, column: 1, endLine: 1, endColumn: 37 }
            ]
        },
        {
            code: 'specify("does something", function() { });',
            errors: [
                { message: 'Invalid "specify()" description found.', line: 1, column: 1, endLine: 1, endColumn: 42 }
            ]
        },
        withInterface('TDD', {
            code: 'test("does something", function() { });',
            errors: [
                { message: 'Invalid "test()" description found.' }
            ]
        }),
        {
            code: 'it("this is a test", function () { });',
            options: [ { pattern: 'required' } ],
            errors: [
                { message: 'Invalid "it()" description found.', line: 1, column: 1, endLine: 1, endColumn: 38 }
            ],
            name: 'reports it titles that do not match the pattern'
        },
        {
            code: 'specify("this is a test", function () { });',
            options: [ { pattern: 'required' } ],
            errors: [
                { message: 'Invalid "specify()" description found.', line: 1, column: 1, endLine: 1, endColumn: 43 }
            ],
            name: 'reports specify titles that do not match the pattern'
        },
        withInterface('TDD', {
            options: [ { pattern: 'required' } ],
            code: 'test("this is a test", function () { });',
            errors: [
                { message: 'Invalid "test()" description found.' }
            ]
        }),
        {
            code: 'customFunction("this is a test", function () { });',
            options: [ { pattern: 'required' } ],
            errors: [
                {
                    message: 'Invalid "customFunction()" description found.',
                    line: 1,
                    column: 1,
                    endLine: 1,
                    endColumn: 50
                }
            ],
            name: 'reports custom test titles that do not match the pattern',
            settings: {
                mocha: {
                    additionalCustomNames: [ { name: 'customFunction', type: 'testCase', interface: 'BDD' } ]
                }
            }
        },
        {
            code: 'customFunction("this is a test", function () { });',
            options: [ { pattern: 'required', message: 'some error message' } ],
            errors: [
                { message: 'some error message', line: 1, column: 1, endLine: 1, endColumn: 50 }
            ],
            name: 'uses custom messages for invalid custom test titles',
            settings: {
                mocha: {
                    additionalCustomNames: [ { name: 'customFunction', type: 'testCase', interface: 'BDD' } ]
                }
            }
        },
        {
            code: 'it("this is a test", function () { });',
            options: [ {} ],
            errors: [
                { message: 'Invalid "it()" description found.', line: 1, column: 1, endLine: 1, endColumn: 38 }
            ],
            name: 'reports invalid test titles with default options'
        },
        {
            code: 'it(`this is a test`, function () { });',
            languageOptions: {
                ecmaVersion: 2019
            },
            errors: [
                { message: 'Invalid "it()" description found.', line: 1, column: 1, endLine: 1, endColumn: 38 }
            ]
        },
        {
            code: [ 'const foo = "this"; it(`', '{foo} is a test`, function () { });' ].join('$'),
            languageOptions: {
                ecmaVersion: 2019
            },
            errors: [
                { message: 'Invalid "it()" description found.', line: 1, column: 21, endLine: 1, endColumn: 60 }
            ]
        }
    ]
});

suite('valid-test-title metadata', function () {
    test('should default to the should-pattern', function () {
        assert.deepStrictEqual(validTestTitleRule.meta?.defaultOptions, [ { pattern: '^should' } ]);
    });
});
