import type { Rule } from 'eslint';
import { hasUnhandledReturnPath } from '../done-callback-paths.ts';
import type { InferSchemaOption, RuleContextWithOption } from '../rule-options.d.ts';
import { createTrackedCallbackVisitors } from './callback-tracking.ts';
import { type DirectTrackedCallbackFunction, isDirectTrackedCallbackFunction } from './tracked-callback-function.ts';

const optionSchema = {
    type: 'object',
    properties: {
        ignorePending: {
            type: 'boolean'
        }
    },
    additionalProperties: false
} as const;

type Option = InferSchemaOption<typeof optionSchema>;
type ResolvedOption = Option & { readonly ignorePending: boolean; };
const defaultOption: ResolvedOption = { ignorePending: false };

function reportUnhandledDoneCallback(
    context: Readonly<Rule.RuleContext>,
    trackedFunction: Readonly<DirectTrackedCallbackFunction>
): void {
    const { callbackName, callbackNode } = trackedFunction;

    const hasUnhandledPath = hasUnhandledReturnPath({
        callbackBinding: trackedFunction.callbackBinding,
        codePath: trackedFunction.codePath,
        operationsBySegmentId: trackedFunction.operationsBySegmentId,
        sourceCode: context.sourceCode
    });

    if (!hasUnhandledPath) {
        return;
    }

    context.report({
        node: callbackNode,
        messageId: 'expectedCallback',
        data: { name: callbackName }
    });
}

export const handleDoneCallbackRule: Readonly<Rule.RuleModule> = {
    meta: {
        type: 'problem',
        docs: {
            description: 'Enforces handling of callbacks for async tests in every branch',
            recommended: true,
            url: 'https://github.com/lo1tuma/eslint-plugin-mocha/blob/main/documentation/rules/handle-done-callback.md'
        },
        schema: [ optionSchema ],
        defaultOptions: [ defaultOption ],
        messages: {
            expectedCallback: 'Expected "{{name}}" callback to be handled.'
        },
        languages: [ 'js/js' ]
    },
    create(context: RuleContextWithOption<ResolvedOption>) {
        const { ignorePending } = context.options[0];
        return createTrackedCallbackVisitors(context, {
            ignorePending,
            onTrackedFunctionEnd(trackedFunction) {
                if (isDirectTrackedCallbackFunction(trackedFunction)) {
                    reportUnhandledDoneCallback(context, trackedFunction);
                }
            },
            trackHandledCallbackArguments: true
        });
    }
};
