import type { Rule } from 'eslint';
import { collectCallbackHandlingNodes } from './callback-handling-node-collector.ts';
import {
    type CallbackHandlingContext,
    type CallbackHandlingOperation,
    type CallbackPathState,
    isRepeatedCallbackHandlingCall
} from './callback-handling-state.ts';

function getRepeatedCallbackHandlingNode(
    context: Readonly<CallbackHandlingContext>,
    pathState: Readonly<CallbackPathState>,
    operation: Readonly<CallbackHandlingOperation>
): Rule.Node | undefined {
    const repeatedNodeByOperationType = {
        callbackHandoff() {
            return undefined;
        },
        bindingAssignment() {
            return undefined;
        },
        containerPropertyAssignment() {
            return undefined;
        },
        destructuringAssignment() {
            return undefined;
        },
        call() {
            return pathState.callbackHandled && isRepeatedCallbackHandlingCall(context.sourceCode, pathState, operation)
                ? operation.node
                : undefined;
        }
    } as const;

    return repeatedNodeByOperationType[operation.type]();
}

export function collectRepeatedCallbackHandlingNodes(
    context: Readonly<CallbackHandlingContext>
): readonly Rule.Node[] {
    return collectCallbackHandlingNodes(context, getRepeatedCallbackHandlingNode);
}
