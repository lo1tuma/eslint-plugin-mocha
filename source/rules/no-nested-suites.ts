import type { Rule } from 'eslint';
import { getParentNode, isFunction } from '../ast/node-types.ts';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import { getMochaStatement, suggestMovingStatement } from './mocha-structure-suggestion.ts';

export const noNestedSuitesRule: Readonly<Rule.RuleModule> = {
    meta: {
        type: 'suggestion',
        docs: {
            description: 'Disallow suites to be nested within other suites',
            recommended: false,
            url: 'https://github.com/lo1tuma/eslint-plugin-mocha/blob/main/documentation/rules/no-nested-suites.md'
        },
        hasSuggestions: true,
        schema: [],
        messages: {
            nestedSuite: 'Unexpected suite nested within another suite.'
        },
        languages: [ 'js/js' ]
    },
    create(context) {
        const suites: {
            readonly statement: Rule.Node | null;
            readonly title: string | null;
            readonly call: Rule.Node;
        }[] = [];

        return createMochaVisitors(context, {
            suite(visitorContext) {
                const statement = getMochaStatement(visitorContext.node);
                const outer = suites[0]?.statement;
                const block = statement === null ? null : getParentNode(statement);
                const callback = block?.type === 'BlockStatement' ? getParentNode(block) : null;
                const [ title ] = visitorContext.node.type === 'CallExpression' ? visitorContext.node.arguments : [];
                const ownTitle = title?.type === 'Literal' && typeof title.value === 'string' ? title.value : null;
                const titles = suites
                    .map(function (suite) {
                        return suite.title;
                    })
                    .concat(ownTitle);
                if (suites.length > 0) {
                    context.report({
                        messageId: 'nestedSuite',
                        node: visitorContext.node,
                        suggest: statement !== null && outer != null && callback !== null && isFunction(callback) &&
                                getParentNode(callback) === suites.at(-1)?.call && titles
                                .every(function (title) {
                                    return title !== null;
                                }) &&
                                suites.every(function (suite) {
                                    return suite.statement !== null;
                                })
                            ? suggestMovingStatement(
                                context.sourceCode,
                                statement,
                                outer,
                                'Move suite to the top level and keep its full title.',
                                titles.join(' ')
                            )
                            : []
                    });
                }

                suites.push({ statement, title: ownTitle, call: visitorContext.node });
            },

            'suite:exit'() {
                suites.pop();
            }
        });
    }
};
