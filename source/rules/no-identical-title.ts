import { getStaticValue } from '@eslint-community/eslint-utils';
import type { Rule, Scope, SourceCode } from 'eslint';
import { createMochaVisitors, type VisitorContext } from '../ast/mocha-visitors.ts';
import { type CallExpression, expectCallExpression, isLiteral } from '../ast/node-types.ts';
import { getLastOrThrow } from '../list.ts';

type Layer = {
    readonly suiteTitles: readonly string[];
    readonly testTitles: readonly string[];
};

function newLayer(): Readonly<Layer> {
    return {
        suiteTitles: [],
        testTitles: []
    };
}

function resolveStringTitle(
    title: Readonly<CallExpression['arguments'][number]>,
    scope: Readonly<Scope.Scope>
): string | null {
    const value = getStaticValue(title, scope)?.value;

    return typeof value === 'string' ? value : null;
}

function extractTitleArgument(sourceCode: Readonly<SourceCode>, node: Readonly<Rule.Node>): string | null {
    const [ title ] = expectCallExpression(node).arguments;
    if (title === undefined) {
        return null;
    }
    if (isLiteral(title)) {
        return title.value?.toString() ?? null;
    }

    return resolveStringTitle(title, sourceCode.getScope(node));
}

export const noIdenticalTitleRule: Readonly<Rule.RuleModule> = {
    meta: {
        type: 'suggestion',
        docs: {
            description: 'Disallow identical titles',
            recommended: true,
            url: 'https://github.com/lo1tuma/eslint-plugin-mocha/blob/main/documentation/rules/no-identical-title.md'
        },
        schema: [],
        messages: {
            duplicateTestTitle: 'Test title is used multiple times in the same test suite.',
            duplicateSuiteTitle: 'Test suite title is used multiple times.'
        },
        languages: [ 'js/js' ]
    },
    create(context) {
        const titleLayers: [Layer, ...Layer[]] = [ newLayer() ];

        function handleTestCaseTitles(visitorContext: Readonly<VisitorContext>, title: string): void {
            const currentLayer = getLastOrThrow(titleLayers);
            const titles = currentLayer.testTitles;

            if (titles.includes(title)) {
                context.report({
                    node: visitorContext.node,
                    messageId: 'duplicateTestTitle'
                });
            }
            titleLayers[titleLayers.length - 1] = {
                ...currentLayer,
                testTitles: [ ...titles, title ]
            };
        }

        function handleTestSuiteTitles(visitorContext: Readonly<VisitorContext>, title: string): void {
            const currentLayer = getLastOrThrow(titleLayers);
            const titles = currentLayer.suiteTitles;

            if (titles.includes(title)) {
                context.report({
                    node: visitorContext.node,
                    messageId: 'duplicateSuiteTitle'
                });
            }
            titleLayers[titleLayers.length - 1] = {
                ...currentLayer,
                suiteTitles: [ ...titles, title ]
            };
        }

        return createMochaVisitors(context, {
            suite(visitorContext) {
                const title = extractTitleArgument(context.sourceCode, visitorContext.node);

                if (title !== null) {
                    handleTestSuiteTitles(visitorContext, title);
                }

                titleLayers.push(newLayer());
            },

            'suite:exit'() {
                titleLayers.pop();
            },

            testCase(visitorContext) {
                const title = extractTitleArgument(context.sourceCode, visitorContext.node);

                if (title === null) {
                    return;
                }

                handleTestCaseTitles(visitorContext, title);
            }
        });
    }
};
