import type { Rule } from 'eslint';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import { type CallExpression, isCallExpression } from '../ast/node-types.ts';
import {
    getStaticNumericConfigValue,
    isDisabledTimeoutValue,
    visitMochaContextConfigCalls
} from '../mocha/config-call.ts';
import type { InferSchemaOption, RuleContextWithOption } from '../rule-options.d.ts';
import { suggestConfiguredBound, useConfiguredBound } from './mocha-config-suggestion.ts';
import { createLimitCheck, type LimitViolation } from './numeric-limit.ts';
import {
    disallowDisabledModeOptionSchema,
    disallowModeOptionSchema,
    maximumNumericMochaConfigOptionSchema,
    rangeNumericMochaConfigOptionSchema
} from './numeric-mocha-config-option-schemas.ts';

const optionSchema = {
    oneOf: [
        disallowModeOptionSchema,
        disallowDisabledModeOptionSchema,
        maximumNumericMochaConfigOptionSchema,
        rangeNumericMochaConfigOptionSchema
    ]
} as const;

type Option = InferSchemaOption<typeof optionSchema>;
const defaultOption: Option = { mode: 'disallow' };

const violationMessageIds: Readonly<Record<LimitViolation['kind'], string>> = {
    aboveMax: 'unexpectedTimeoutAboveMax',
    outsideRange: 'unexpectedTimeoutOutsideRange'
};

function reportTimeoutViolation(
    context: Readonly<Rule.RuleContext>,
    node: Readonly<CallExpression>,
    violation: LimitViolation
): void {
    context.report({
        messageId: violationMessageIds[violation.kind],
        data: violation.data,
        suggest: isDisabledTimeoutValue(violation.bound)
            ? []
            : suggestConfiguredBound(context, node, violation.bound),
        node
    });
}

type TimeoutValueCheck = (node: Readonly<CallExpression>, value: number) => void;

function createTimeoutValueCheck(
    context: Readonly<Rule.RuleContext>,
    option: Readonly<Exclude<Option, { readonly mode: 'disallow'; }>>
): TimeoutValueCheck {
    if (option.mode === 'disallowDisabled') {
        return function (node, value) {
            if (isDisabledTimeoutValue(value)) {
                context.report({ messageId: 'unexpectedDisabledTimeout', node });
            }
        };
    }

    const checkLimit = createLimitCheck(option);

    return function (node, value) {
        const violation = checkLimit(value);

        if (violation !== null) {
            reportTimeoutViolation(context, node, violation);
        }
    };
}

type TimeoutCallCheck = (node: Readonly<CallExpression>) => void;

function createTimeoutCallCheck(context: Readonly<Rule.RuleContext>, option: Readonly<Option>): TimeoutCallCheck {
    if (option.mode === 'disallow') {
        return function (node) {
            context.report({ messageId: 'unexpectedTimeout', node });
        };
    }

    const checkTimeoutValue = createTimeoutValueCheck(context, option);

    return function (node) {
        const value = getStaticNumericConfigValue(node, context.sourceCode);

        if (value !== null) {
            checkTimeoutValue(node, value);
        }
    };
}

export const limitTimeoutRule: Readonly<Rule.RuleModule> = {
    meta: {
        type: 'suggestion',
        docs: {
            description: 'Enforce limits for Mocha timeouts',
            recommended: false,
            url: 'https://github.com/lo1tuma/eslint-plugin-mocha/blob/main/documentation/rules/limit-timeout.md'
        },
        hasSuggestions: true,
        schema: [ optionSchema ],
        defaultOptions: [ defaultOption ],
        messages: {
            useConfiguredBound,
            unexpectedTimeout: 'Unexpected use of Mocha timeout configuration.',
            unexpectedDisabledTimeout: 'Unexpected disabled Mocha timeout.',
            unexpectedTimeoutAboveMax: 'Unexpected Mocha timeout value {{value}}. Maximum allowed is {{max}}.',
            unexpectedTimeoutOutsideRange:
                'Unexpected Mocha timeout value {{value}}. Expected a value between {{min}} and {{max}}.'
        },
        languages: [ 'js/js' ]
    },
    create(context: RuleContextWithOption<Option>) {
        const checkTimeoutCall = createTimeoutCallCheck(context, context.options[0]);

        return createMochaVisitors(context, {
            config(visitorContext) {
                const { node } = visitorContext;

                if (visitorContext.config === 'timeout' && isCallExpression(node)) {
                    checkTimeoutCall(node);
                }
            },

            anyTestEntityCallback(visitorContext) {
                visitMochaContextConfigCalls(context.sourceCode, visitorContext.node.body, 'timeout', checkTimeoutCall);
            }
        });
    }
};
