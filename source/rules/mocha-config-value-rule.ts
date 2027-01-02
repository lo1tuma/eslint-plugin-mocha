import type { Rule } from 'eslint';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import { type CallExpression, isCallExpression } from '../ast/node-types.ts';
import {
    getStaticNumericConfigValue,
    visitMochaContextConfigCalls
} from '../mocha/config-call.ts';
import type { RuleContextWithOption } from '../rule-options.d.ts';
import { suggestConfiguredBound, useConfiguredBound } from './mocha-config-suggestion.ts';
import { createLimitCheck, type NumericLimit } from './numeric-limit.ts';
import {
    disallowModeOptionSchema,
    maximumNumericMochaConfigOptionSchema,
    rangeNumericMochaConfigOptionSchema
} from './numeric-mocha-config-option-schemas.ts';

type MochaConfigName = Parameters<typeof visitMochaContextConfigCalls> extends [
    unknown,
    unknown,
    infer ConfigName,
    ...unknown[]
] ? ConfigName
    : never;

type NumericMochaConfigLimitOption = NumericLimit | { readonly mode: 'disallow'; };

const numericMochaConfigLimitOptionSchema = {
    oneOf: [
        disallowModeOptionSchema,
        maximumNumericMochaConfigOptionSchema,
        rangeNumericMochaConfigOptionSchema
    ]
} as const;

const defaultNumericMochaConfigLimitOption: NumericMochaConfigLimitOption = { mode: 'disallow' };

type RuleDefinition<MessageId extends string> = {
    readonly configName: MochaConfigName;
    readonly description: string;
    readonly messageIds: {
        readonly aboveMax: MessageId;
        readonly disallow: MessageId;
        readonly outsideRange: MessageId;
    };
    readonly messages: Readonly<Record<MessageId, string>>;
    readonly name: string;
};

type ConfigCallCheck = (node: Readonly<CallExpression>) => void;

function createConfigCallCheck<MessageId extends string>(
    context: Readonly<Rule.RuleContext>,
    messageIds: Readonly<RuleDefinition<MessageId>['messageIds']>,
    option: Readonly<NumericMochaConfigLimitOption>
): ConfigCallCheck {
    if (option.mode === 'disallow') {
        return function (node) {
            context.report({ messageId: messageIds.disallow, node });
        };
    }

    const checkLimit = createLimitCheck(option);

    return function (node) {
        const value = getStaticNumericConfigValue(node, context.sourceCode);
        const violation = value === null ? null : checkLimit(value);

        if (violation !== null) {
            context.report({
                messageId: messageIds[violation.kind],
                data: violation.data,
                suggest: suggestConfiguredBound(context, node, violation.bound),
                node
            });
        }
    };
}

export function createSimpleNumericMochaConfigLimitRule<MessageId extends string>(
    ruleDefinition: Readonly<RuleDefinition<MessageId>>
): Readonly<Rule.RuleModule> {
    return {
        meta: {
            type: 'suggestion',
            languages: [ 'js/js' ],
            docs: {
                description: ruleDefinition.description,
                recommended: false,
                url: `https://github.com/lo1tuma/eslint-plugin-mocha/blob/main/documentation/rules/${ruleDefinition.name}.md`
            },
            defaultOptions: [ defaultNumericMochaConfigLimitOption ],
            messages: { ...ruleDefinition.messages, useConfiguredBound },
            hasSuggestions: true,
            schema: [ numericMochaConfigLimitOptionSchema ]
        },
        create(context: RuleContextWithOption<NumericMochaConfigLimitOption>) {
            const option = context.options[0];
            const checkConfigCall = createConfigCallCheck(context, ruleDefinition.messageIds, option);

            return createMochaVisitors(context, {
                config(visitorContext) {
                    const { node } = visitorContext;

                    if (visitorContext.config === ruleDefinition.configName && isCallExpression(node)) {
                        checkConfigCall(node);
                    }
                },

                anyTestEntityCallback(visitorContext) {
                    visitMochaContextConfigCalls(
                        context.sourceCode,
                        visitorContext.node.body,
                        ruleDefinition.configName,
                        checkConfigCall
                    );
                }
            });
        }
    };
}
