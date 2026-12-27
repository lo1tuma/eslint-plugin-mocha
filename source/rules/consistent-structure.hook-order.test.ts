import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { consistentStructureRule } from './consistent-structure.ts';

const ruleTester = new RuleTester({ languageOptions: { sourceType: 'script' } });
const options = [ { hookOrder: 'setup-teardown' } ];

ruleTester.run('consistent-structure hook order', consistentStructureRule, {
    valid: [
        {
            code: 'describe(function() { after(function() {}); before(function() {}); });',
            options: [ { hookOrder: 'off' } ],
            name: 'allows any hook order when hook order is off'
        },
        {
            code: 'describe(function() { beforeEach(function() {}); beforeEach(function() {}); });',
            options,
            name: 'allows repeated hooks of the same phase'
        },
        {
            code: 'describe(function() { after(function() {}); scenario.before(function() {}); });',
            options,
            name: 'ignores a custom test whose name ends like a hook',
            settings: {
                mocha: {
                    additionalCustomNames: [ { name: 'scenario.before', type: 'testCase', interface: 'BDD' } ]
                }
            }
        }
    ],
    invalid: [
        {
            code: 'describe(function() { around(function() {}); beforeEach(function() {}); before(function() {}); });',
            options,
            errors: [ {
                message: 'Unexpected Mocha `before()` hook after `beforeEach()` hook.',
                line: 1,
                column: 73,
                endLine: 1,
                endColumn: 94,
                suggestions: [ {
                    desc: 'Reorder Mocha declarations.',
                    output:
                        'describe(function() { around(function() {}); before(function() {});\nbeforeEach(function() {}); });'
                } ]
            } ],
            name: 'reports built-in hooks that follow a custom hook without a phase',
            settings: {
                mocha: {
                    additionalCustomNames: [ { name: 'around', type: 'hook', interface: 'BDD' } ]
                }
            }
        },
        {
            code: 'describe(function() { after(function() {}); before(function() {}); beforeEach(function() {}); });',
            options,
            errors: [
                {
                    message: 'Unexpected Mocha `before()` hook after `after()` hook.',
                    line: 1,
                    column: 45,
                    endLine: 1,
                    endColumn: 66,
                    suggestions: [ {
                        desc: 'Reorder Mocha declarations.',
                        output:
                            'describe(function() { before(function() {});\nbeforeEach(function() {});\nafter(function() {}); });'
                    } ]
                },
                {
                    message: 'Unexpected Mocha `beforeEach()` hook after `after()` hook.',
                    line: 1,
                    column: 68,
                    endLine: 1,
                    endColumn: 93
                }
            ],
            name: 'reports every hook that follows a later phase'
        },
        {
            code: 'describe(function() { before(function() {}); beforeEach(function() {}); before(function() {}); });',
            options,
            errors: [ {
                message: 'Unexpected Mocha `before()` hook after `beforeEach()` hook.',
                line: 1,
                column: 73,
                endLine: 1,
                endColumn: 94,
                suggestions: [ {
                    desc: 'Reorder Mocha declarations.',
                    output:
                        'describe(function() { before(function() {});\nbefore(function() {});\nbeforeEach(function() {}); });'
                } ]
            } ],
            name: 'reports a hook that returns to an earlier phase'
        },
        {
            code: 'describe(function() { after(function() {}); each().after(function() {}); before(function() {}); });',
            options,
            errors: [ {
                message: 'Unexpected Mocha `before()` hook after `after()` hook.',
                line: 1,
                column: 74,
                endLine: 1,
                endColumn: 95
            } ],
            name: 'names the first hook of the latest phase',
            settings: {
                mocha: {
                    additionalCustomNames: [ { name: 'each().after', type: 'hook', interface: 'BDD' } ]
                }
            }
        }
    ]
});
