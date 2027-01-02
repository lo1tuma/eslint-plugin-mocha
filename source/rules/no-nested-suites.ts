import type { Rule, SourceCode } from 'eslint';
import { expectCallExpression, getParentNode } from '../ast/node-types.ts';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import { getLastOrThrow } from '../list.ts';
import { getTitleDescription } from '../title-description.ts';
import { getMochaStatement, suggestMovingStatement } from './mocha-structure-suggestion.ts';

type HoistableSuite = {
    readonly statement: NonNullable<ReturnType<typeof getMochaStatement>>;
    readonly title: string;
    readonly call: Rule.Node;
};

function readHoistableSuite(sourceCode: Readonly<SourceCode>, call: Rule.Node): HoistableSuite | null {
    const statement = getMochaStatement(call);
    const title = getTitleDescription(sourceCode, expectCallExpression(call));
    return statement === null || title.kind !== 'static' ? null : { statement, title: title.value, call };
}

function isHoistable(suite: Readonly<HoistableSuite> | null): suite is HoistableSuite {
    return suite !== null;
}

function isDirectChild(statement: Rule.Node, parentCall: Readonly<Rule.Node>): boolean {
    const callback = getParentNode(getParentNode(statement));
    return getParentNode(callback) === parentCall;
}

function suggestHoistingSuite(
    context: Readonly<Rule.RuleContext>,
    current: Readonly<HoistableSuite> | null,
    parents: readonly (HoistableSuite | null)[]
): NonNullable<Rule.ReportDescriptor['suggest']> {
    if (current === null || !parents.every(isHoistable)) {
        return [];
    }

    const outermost = getLastOrThrow(parents.slice(0, 1));
    if (!isDirectChild(current.statement, getLastOrThrow(parents).call)) {
        return [];
    }
    const titles = [ ...parents, current ].map(function (suite) {
        return suite.title;
    });
    return suggestMovingStatement(context.sourceCode, current.statement, outermost.statement, {
        desc: 'Move suite to the top level and keep its full title.',
        title: titles.join(' ')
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
        const suites: (HoistableSuite | null)[] = [];

        return createMochaVisitors(context, {
            suite(visitorContext) {
                const suite = readHoistableSuite(context.sourceCode, visitorContext.node);
                if (suites.length > 0) {
                    context.report({
                        messageId: 'nestedSuite',
                        node: visitorContext.node,
                        suggest: suggestHoistingSuite(context, suite, suites)
                    });
                }
                suites.push(visitorContext.modifier === null ? suite : null);
            },

            'suite:exit'() {
                suites.pop();
            }
        });
    }
};
