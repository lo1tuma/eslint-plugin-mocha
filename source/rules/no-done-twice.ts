import type { Rule } from 'eslint';
import { collectRepeatedCallbackHandlingNodes } from '../repeated-callback-handling-paths.ts';
import { createTrackedCallbackVisitors } from './callback-tracking.ts';
import { type DirectTrackedCallbackFunction, isDirectTrackedCallbackFunction } from './tracked-callback-function.ts';

function reportDoneTwice(
    context: Readonly<Rule.RuleContext>,
    trackedFunction: Readonly<DirectTrackedCallbackFunction>
): void {
    const reportedNodes = collectRepeatedCallbackHandlingNodes({
        callbackBinding: trackedFunction.callbackBinding,
        codePath: trackedFunction.codePath,
        operationsBySegmentId: trackedFunction.operationsBySegmentId,
        sourceCode: context.sourceCode
    });

    for (const node of reportedNodes) {
        context.report({
            node,
            messageId: 'unexpectedDoneTwice'
        });
    }
}

export const noDoneTwiceRule: Readonly<Rule.RuleModule> = {
    meta: {
        type: 'problem',
        docs: {
            description: 'Disallow calling a Mocha callback more than once',
            recommended: true,
            url: 'https://github.com/lo1tuma/eslint-plugin-mocha/blob/main/documentation/rules/no-done-twice.md'
        },
        schema: [],
        messages: {
            unexpectedDoneTwice: 'Do not call the Mocha callback more than once'
        },
        languages: [ 'js/js' ]
    },
    create(context) {
        return createTrackedCallbackVisitors(context, {
            ignorePending: false,
            onTrackedFunctionEnd(trackedFunction) {
                if (isDirectTrackedCallbackFunction(trackedFunction)) {
                    reportDoneTwice(context, trackedFunction);
                }
            },
            trackHandledCallbackArguments: false
        });
    }
};
