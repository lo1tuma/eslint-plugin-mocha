import type { Rule } from 'eslint';
import { collectCallbackHandlingNodes } from './callback-handling-node-collector.ts';
import {
    type CallbackHandlingContext,
    type CallbackHandlingOperation,
    type CallbackPathState,
    isRepeatedCallbackHandlingCall
} from './callback-handling-state.ts';
import { separateReferencePairs } from './callback-reference-pairs.ts';

function getRepeatedCallbackHandlingNode(
    context: Readonly<CallbackHandlingContext>,
    pathState: Readonly<CallbackPathState>,
    operation: Readonly<CallbackHandlingOperation>
): Rule.Node | undefined {
    return pathState.callbackHandled && isRepeatedCallbackHandlingCall(context.sourceCode, pathState, operation)
        ? operation.node
        : undefined;
}

export function collectRepeatedCallbackHandlingNodes(
    context: Readonly<CallbackHandlingContext>
): readonly Rule.Node[] {
    return collectCallbackHandlingNodes(context, getRepeatedCallbackHandlingNode, separateReferencePairs);
}
