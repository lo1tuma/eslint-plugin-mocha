import type { Rule } from 'eslint';
import { expectCallExpression, getParentNode, isFunction } from '../ast/node-types.ts';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import { getMochaStatement, suggestMovingStatement } from './mocha-structure-suggestion.ts';

type SuiteRegistration = {
    readonly statement: Rule.Node | null;
    readonly title: string | null;
    readonly call: Rule.Node;
};

function readSuite(call: Rule.Node): SuiteRegistration {
    const [ title ] = expectCallExpression(call).arguments;
    return {
        statement: getMochaStatement(call),
        title: title?.type === 'Literal' && typeof title.value === 'string' ? title.value : null,
        call
    };
}

function isDirectChild(statement: Rule.Node, parentCall: Readonly<Rule.Node> | undefined): boolean {
    const block = getParentNode(statement);
    const callback = block.type === 'BlockStatement' ? getParentNode(block) : null;
    return callback !== null && isFunction(callback) && getParentNode(callback) === parentCall;
}

function getFullTitle(path: readonly SuiteRegistration[]): string | null {
    if (
        path.some(function (suite) {
            return suite.statement === null || suite.title === null;
        })
    ) {
        return null;
    }
    return path
        .map(function (suite) {
            return suite.title;
        })
        .join(' ');
}

function isDirectlyWithinSuite(statement: Rule.Node, suites: readonly SuiteRegistration[]): boolean {
    return isDirectChild(statement, suites.at(-1)?.call);
}

function suggestHoistingSuite(
    context: Readonly<Rule.RuleContext>,
    current: Readonly<SuiteRegistration>,
    suites: readonly SuiteRegistration[]
): NonNullable<Rule.ReportDescriptor['suggest']> {
    const [ outer ] = suites;
    const { statement } = current;
    if (outer === undefined || statement === null || outer.statement === null) {
        return [];
    }

    const title = getFullTitle([ ...suites, current ]);
    if (title === null || !isDirectlyWithinSuite(statement, suites)) {
        return [];
    }
    return suggestMovingStatement(context.sourceCode, statement, outer.statement, {
        desc: 'Move suite to the top level and keep its full title.',
        title
    });
}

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
        const suites: SuiteRegistration[] = [];

        return createMochaVisitors(context, {
            suite(visitorContext) {
                const suite = readSuite(visitorContext.node);
                if (suites.length > 0) {
                    context.report({
                        messageId: 'nestedSuite',
                        node: visitorContext.node,
                        suggest: suggestHoistingSuite(context, suite, suites)
                    });
                }
                suites.push(suite);
            },

            'suite:exit'() {
                suites.pop();
            }
        });
    }
};
