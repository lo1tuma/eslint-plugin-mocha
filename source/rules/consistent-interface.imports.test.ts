import { meta, parseForESLint } from '@typescript-eslint/parser';
import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { consistentInterfaceRule } from './consistent-interface.ts';

const ruleTester = new RuleTester({ languageOptions: { ecmaVersion: 2020, sourceType: 'module' } });
const typescriptLanguageOptions = { parser: { meta, parseForESLint }, sourceType: 'module' } as const;
const message = 'Unexpected use of require interface instead of global BDD';

ruleTester.run('consistent-interface import detection', consistentInterfaceRule, {
    valid: [
        {
            code: 'var answer = 42;',
            languageOptions: { ecmaVersion: 2020, sourceType: 'script' },
            name: 'accepts scripts without nested scopes'
        },
        {
            code: 'import {describe} from "mocha";',
            name: 'ignores unused mocha imports'
        },
        {
            code: 'import {describe} from "other"; describe("foo", () => {});',
            name: 'ignores interface method names imported from other packages'
        }
    ],
    invalid: [
        {
            code: 'import {describe as foo} from "mocha"; foo("foo", () => {});',
            output: null,
            errors: [ { message, line: 1, column: 21, endLine: 1, endColumn: 24 } ],
            name: 'keeps an aliased import that would leave its alias undefined'
        },
        {
            code: 'import {suite} from "mocha"; suite("foo", () => {});',
            output: null,
            errors: [ { message, line: 1, column: 9, endLine: 1, endColumn: 14 } ],
            name: 'keeps an import that the configured globals do not provide'
        },
        {
            code: 'import {describe} from "mocha"; describe("foo", () => {}); export {describe};',
            output: null,
            errors: [ { message, line: 1, column: 9, endLine: 1, endColumn: 17 } ],
            name: 'keeps an import that is exported again'
        },
        {
            code: 'import {describe} from "mocha"; describe("foo", () => {}); describe = null;',
            output: null,
            errors: [ { message, line: 1, column: 9, endLine: 1, endColumn: 17 } ],
            name: 'keeps an import that is reassigned'
        }
    ]
});

ruleTester.run('consistent-interface type imports', consistentInterfaceRule, {
    valid: [],
    invalid: [
        {
            code: 'import {describe} from "mocha"; describe("foo", () => {}); type Suite = describe;',
            output: null,
            languageOptions: typescriptLanguageOptions,
            errors: [ { message, line: 1, column: 9, endLine: 1, endColumn: 17 } ],
            name: 'keeps an import that is also used as a type'
        },
        {
            code: 'import {describe} from "mocha"; describe("foo", () => {});',
            output: 'describe("foo", () => {});',
            languageOptions: typescriptLanguageOptions,
            errors: [ { message, line: 1, column: 9, endLine: 1, endColumn: 17 } ],
            name: 'removes an import that TypeScript code only uses as a value'
        },
        {
            code: 'import type {describe} from "mocha"; type Suite = typeof describe;',
            output: null,
            languageOptions: typescriptLanguageOptions,
            errors: [ { message, line: 1, column: 14, endLine: 1, endColumn: 22 } ],
            name: 'keeps a type-only import declaration'
        },
        {
            code: 'import {type describe} from "mocha"; type Suite = typeof describe;',
            output: null,
            languageOptions: typescriptLanguageOptions,
            errors: [ { message, line: 1, column: 14, endLine: 1, endColumn: 22 } ],
            name: 'keeps a type-only import specifier'
        }
    ]
});

ruleTester.run('consistent-interface partial import removal', consistentInterfaceRule, {
    valid: [],
    invalid: [
        {
            code: 'import {describe, it as spec} from "mocha"; describe("foo", spec);',
            output: 'import {it as spec} from "mocha"; describe("foo", spec);',
            errors: [
                { message, line: 1, column: 9, endLine: 1, endColumn: 17 },
                { message, line: 1, column: 25, endLine: 1, endColumn: 29 }
            ],
            name: 'removes an import specifier next to an aliased one'
        },
        {
            code: 'import {run, describe, it} from "mocha"; describe("foo", it); run();',
            output: 'import {run} from "mocha"; describe("foo", it); run();',
            errors: [
                { message, line: 1, column: 14, endLine: 1, endColumn: 22 },
                { message, line: 1, column: 24, endLine: 1, endColumn: 26 }
            ],
            name: 'removes consecutive trailing import specifiers'
        },
        {
            code:
                'import {describe, it, run, before, Runner, after} from "mocha"; describe(it, before, after); run(Runner);',
            output: 'import {run, Runner} from "mocha"; describe(it, before, after); run(Runner);',
            errors: [
                { message, line: 1, column: 9, endLine: 1, endColumn: 17 },
                { message, line: 1, column: 19, endLine: 1, endColumn: 21 },
                { message, line: 1, column: 28, endLine: 1, endColumn: 34 },
                { message, line: 1, column: 44, endLine: 1, endColumn: 49 }
            ],
            name: 'removes import specifiers around retained ones'
        },
        {
            code: 'import {describe} from "mocha"; prepare(); import {it} from "mocha"; describe("foo", it);',
            output: 'prepare(); describe("foo", it);',
            errors: [
                { message, line: 1, column: 9, endLine: 1, endColumn: 17 },
                { message, line: 1, column: 52, endLine: 1, endColumn: 54 }
            ],
            name: 'removes the specifiers of every mocha import declaration'
        }
    ]
});
