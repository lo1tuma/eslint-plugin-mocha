import type { Rule } from 'eslint';
import { getParentNode, isFunction } from '../ast/node-types.ts';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import { getMochaStatement, suggestMovingStatement } from './mocha-structure-suggestion.ts';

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

        function report(node: Rule.Node, messageId: string): void {
            const statement = getMochaStatement(node);
            const registration = registrations[0];
            const outer = registration === undefined ? null : getMochaStatement(registration);
            const block = statement === null ? null : getParentNode(statement);
            const callback = block?.type === 'BlockStatement' ? getParentNode(block) : null;
            context.report({
                messageId,
                node,
                suggest: statement !== null && outer !== null && callback !== null && isFunction(callback) &&
                        registrations.includes(getParentNode(callback))
                    ? suggestMovingStatement(
                        context.sourceCode,
                        statement,
                        outer,
                        'Register outside the test or hook.',
                        null
                    )
                    : []
            });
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
