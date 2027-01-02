import type { Rule } from 'eslint';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import type { RuleContextWithOption } from '../rule-options.d.ts';
import { createHookInlining } from './inline-mocha-hooks.ts';
import {
    allowMochaCallOptionSchema,
    defaultAllowMochaCallOption,
    normalizeMochaCallName,
    type ResolvedAllowMochaCallOption
} from './mocha-call-allowance.ts';

export const noHooksRule: Readonly<Rule.RuleModule> = {
    meta: {
        type: 'suggestion',
        docs: {
            description: 'Disallow hooks',
            recommended: false,
            url: 'https://github.com/lo1tuma/eslint-plugin-mocha/blob/main/documentation/rules/no-hooks.md'
        },
        hasSuggestions: true,
        schema: [ allowMochaCallOptionSchema ],
        defaultOptions: [ defaultAllowMochaCallOption ],
        messages: {
            unexpectedHook: 'Unexpected use of Mocha `{{name}}` hook'
        },
        languages: [ 'js/js' ]
    },

    create(context: RuleContextWithOption<ResolvedAllowMochaCallOption>) {
        const { allow } = context.options[0];
        const allowList = new Set(allow.map(normalizeMochaCallName));
        const inlining = createHookInlining(context, allowList);

        return createMochaVisitors(context, {
            suiteCallback: inlining.trackSuite,
            hook(visitorContext) {
                const isHookAllowed = allowList.has(visitorContext.name);

                if (!isHookAllowed) {
                    context.report({
                        node: visitorContext.node,
                        messageId: 'unexpectedHook',
                        data: { name: visitorContext.name },
                        suggest: inlining.suggest(visitorContext.node)
                    });
                }
            }
        });
    }
};
