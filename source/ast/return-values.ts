import { getLastOrThrow } from '../list.ts';
import { isAssignmentExpression } from './node-types.ts';
import type { TraversableNode } from './visit-child-nodes.ts';

type ReturnValues = {
    readonly returned: readonly TraversableNode[];
    readonly discarded: readonly TraversableNode[];
};

function combineReturnValues(left: ReturnValues, right: ReturnValues): ReturnValues {
    return {
        returned: [ ...left.returned, ...right.returned ],
        discarded: [ ...left.discarded, ...right.discarded ]
    };
}

function prependDiscardedValues(expressions: readonly TraversableNode[], values: ReturnValues): ReturnValues {
    return {
        returned: values.returned,
        discarded: [ ...expressions, ...values.discarded ]
    };
}

export function splitReturnValues(expression: Readonly<TraversableNode>): ReturnValues {
    if (expression.type === 'ConditionalExpression') {
        const branches = combineReturnValues(
            splitReturnValues(expression.consequent),
            splitReturnValues(expression.alternate)
        );
        return prependDiscardedValues([ expression.test ], branches);
    }
    if (expression.type === 'LogicalExpression') {
        return combineReturnValues(splitReturnValues(expression.left), splitReturnValues(expression.right));
    }
    if (expression.type === 'SequenceExpression') {
        return prependDiscardedValues(
            expression.expressions.slice(0, -1),
            splitReturnValues(getLastOrThrow(expression.expressions))
        );
    }
    if (isAssignmentExpression(expression) && expression.operator === '=') {
        return splitReturnValues(expression.right);
    }
    return { returned: [ expression ], discarded: [] };
}
