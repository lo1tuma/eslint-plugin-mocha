import type { Rule } from 'eslint';
import { getParentNode } from '../ast/node-types.ts';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import { getLastOrThrow } from '../list.ts';
import { getMochaStatement, suggestMovingStatement } from './mocha-structure-suggestion.ts';

function isDirectRegistration(statement: Rule.Node, parents: readonly Rule.Node[]): boolean {
    const callback = getParentNode(getParentNode(statement));
    return parents.includes(getParentNode(callback));
}

export const noNestedTestsRule: Readonly<Rule.RuleModule> = {
    meta: {
        type: 'problem',
        docs: {
            description: 'Disallow tests to be nested within other tests',
            recommended: true,
            url: 'https://github.com/lo1tuma/eslint-plugin-mocha/blob/main/documentation/rules/no-nested-tests.md'
        },
        hasSuggestions: true,
        schema: [],
        messages: {
            suiteNestedInHook: 'Unexpected suite nested within a test hook.',
            suiteNestedInTest: 'Unexpected suite nested within a test.',
            testNestedInTest: 'Unexpected test nested within another test.',
            testNestedInHook: 'Unexpected test nested within a test hook.',
            hookNestedInHook: 'Unexpected test hook nested within a test hook.'
        },
        languages: [ 'js/js' ]
    },
    create(context) {
        const registrations: Rule.Node[] = [];

        function suggestHoisting(node: Rule.Node): NonNullable<Rule.ReportDescriptor['suggest']> {
            const statement = getMochaStatement(node);
            if (statement === null || !isDirectRegistration(statement, registrations)) {
                return [];
            }
            const outer = getMochaStatement(getLastOrThrow(registrations.slice(0, 1)));
            return outer === null ? [] : suggestMovingStatement(context.sourceCode, statement, outer, {
                desc: 'Register outside the test or hook.',
                title: null
            });
        }

        function report(node: Rule.Node, messageId: string): void {
            context.report({ messageId, node, suggest: suggestHoisting(node) });
        }

        let hooksNesting = 0;
        let testCaseNesting = 0;

        function reportNestedSuite(node: Readonly<Rule.Node>): void {
            if (hooksNesting > 0) {
                report(node, 'suiteNestedInHook');
            } else if (testCaseNesting > 0) {
                report(node, 'suiteNestedInTest');
            }
        }

        function reportNestedTestCase(node: Readonly<Rule.Node>): void {
            if (testCaseNesting > 0) {
                report(node, 'testNestedInTest');
            } else if (hooksNesting > 0) {
                report(node, 'testNestedInHook');
            }
        }

        function enterHook(node: Readonly<Rule.Node>): void {
            if (hooksNesting > 0) {
                report(node, 'hookNestedInHook');
            }
            registrations.push(node);
            hooksNesting += 1;
        }

        return createMochaVisitors(context, {
            suite({ node }) {
                reportNestedSuite(node);
            },

            testCase({ node }) {
                reportNestedTestCase(node);
                registrations.push(node);
                testCaseNesting += 1;
            },

            'testCase:exit'() {
                registrations.pop();
                testCaseNesting -= 1;
            },

            hook({ node }) {
                enterHook(node);
            },

            'hook:exit'() {
                registrations.pop();
                hooksNesting -= 1;
            }
        });
    }
};
