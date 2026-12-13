import type { Rule } from 'eslint';
import { getParentNode, isFunction } from '../ast/node-types.ts';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import { getMochaStatement, suggestMovingStatement } from './mocha-structure-suggestion.ts';

function isDirectRegistration(statement: Rule.Node, parents: readonly Rule.Node[]): boolean {
    const block = getParentNode(statement);
    if (block.type !== 'BlockStatement') {
        return false;
    }
    const callback = getParentNode(block);
    return isFunction(callback) && parents.includes(getParentNode(callback));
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
            const [ registration ] = registrations;
            if (statement === null || registration === undefined || !isDirectRegistration(statement, registrations)) {
                return [];
            }
            const outer = getMochaStatement(registration);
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
            anyTestEntity(visitorContext) {
                if (visitorContext.type === 'suite') {
                    reportNestedSuite(visitorContext.node);
                    return;
                }

                if (visitorContext.type === 'testCase') {
                    reportNestedTestCase(visitorContext.node);
                    registrations.push(visitorContext.node);
                    testCaseNesting += 1;
                    return;
                }

                if (visitorContext.type === 'hook') {
                    enterHook(visitorContext.node);
                }
            },

            'anyTestEntity:exit'(visitorContext) {
                if (visitorContext.type === 'testCase') {
                    registrations.pop();
                    testCaseNesting -= 1;
                } else if (visitorContext.type === 'hook') {
                    registrations.pop();
                    hooksNesting -= 1;
                }
            }
        });
    }
};
