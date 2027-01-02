import type { Rule } from 'eslint';
import { createMochaVisitors, type VisitorContext } from '../ast/mocha-visitors.ts';
import { getLastOrThrow } from '../list.ts';
import type { RuleContextWithOption } from '../rule-options.d.ts';
import { createHookInlining } from './inline-mocha-hooks.ts';
import {
    allowMochaCallOptionSchema,
    defaultAllowMochaCallOption,
    normalizeMochaCallName,
    type ResolvedAllowMochaCallOption
} from './mocha-call-allowance.ts';

type Layer = {
    readonly hooks: readonly VisitorContext[];
    readonly testCount: number;
};

const emptyLayer: Layer = { hooks: [], testCount: 0 };

export const noHooksForSingleChildRule: Readonly<Rule.RuleModule> = {
    meta: {
        type: 'suggestion',
        docs: {
            description: 'Disallow hooks with a single direct child',
            recommended: false,
            url: 'https://github.com/lo1tuma/eslint-plugin-mocha/blob/main/documentation/rules/no-hooks-for-single-child.md'
        },
        hasSuggestions: true,
        schema: [ allowMochaCallOptionSchema ],
        defaultOptions: [ defaultAllowMochaCallOption ],
        messages: {
            unexpectedHookForSingleChild: 'Unexpected use of Mocha `{{name}}` hook with only one direct child.'
        },
        languages: [ 'js/js' ]
    },
    create(context: RuleContextWithOption<ResolvedAllowMochaCallOption>) {
        const { allow } = context.options[0];
        const allowedHooks = new Set(allow.map(normalizeMochaCallName));
        const inlining = createHookInlining(context, allowedHooks);
        let layers: readonly Layer[] = [ emptyLayer ];

        function increaseTestCount(): void {
            layers = layers.map(function (layer) {
                return { ...layer, testCount: layer.testCount + 1 };
            });
        }

        function reportHooksForSingleChild(layer: Readonly<Layer>): void {
            if (layer.testCount > 1) {
                return;
            }
            const disallowedHooks = layer.hooks.filter(function (hook) {
                return !allowedHooks.has(hook.name);
            });
            for (const hook of disallowedHooks) {
                context.report({
                    node: hook.node,
                    messageId: 'unexpectedHookForSingleChild',
                    data: { name: hook.name },
                    suggest: inlining.suggest(hook.node)
                });
            }
        }

        function leaveLayer(): void {
            reportHooksForSingleChild(getLastOrThrow(layers));
            layers = layers.slice(0, -1);
        }

        return createMochaVisitors(context, {
            suiteCallback: inlining.trackSuite,
            suite() {
                increaseTestCount();
                layers = [ ...layers, emptyLayer ];
            },
            'suite:exit': leaveLayer,

            testCase() {
                increaseTestCount();
            },

            hook(visitorContext) {
                const currentLayer = getLastOrThrow(layers);
                layers = [
                    ...layers.slice(0, -1),
                    { ...currentLayer, hooks: [ ...currentLayer.hooks, visitorContext ] }
                ];
            },

            'Program:exit': leaveLayer
        });
    }
};
