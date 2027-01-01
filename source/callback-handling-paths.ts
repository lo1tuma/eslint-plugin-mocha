import type { Rule } from 'eslint';
import { collectCallbackHandlingNodes } from './callback-handling-node-collector.ts';
import {
    type CallbackHandlingContext,
    type CallbackHandlingOperation,
    type CallbackPathState,
    getCodeAfterCallbackHandlingNode,
    mergePathStates
} from './callback-handling-state.ts';

export function collectCodeAfterCallbackHandlingNodes(
    context: Readonly<CallbackHandlingContext>
): readonly Rule.Node[] {
    function getReportedNode(
        _context: Readonly<CallbackHandlingContext>,
        pathState: Readonly<CallbackPathState>,
        operation: Readonly<CallbackHandlingOperation>
    ): Rule.Node | undefined {
        return getCodeAfterCallbackHandlingNode(context.sourceCode, pathState, operation);
    }

    return collectCallbackHandlingNodes(context, getReportedNode, mergePathStates);
}
