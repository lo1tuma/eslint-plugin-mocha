import type { Rule, SourceCode } from 'eslint';
import { getContainedValues } from './ast/contained-values.ts';
import { findCurrentValue } from './ast/current-value.ts';
import { asRuleNode } from './ast/rule-node.ts';
import {
    getTrackedContainerPropertiesFromExpression,
    isTrackedCallbackExpression,
    type TrackedReferenceState
} from './tracked-callback-reference-state.ts';

export function isOrHoldsCallback(
    sourceCode: Readonly<SourceCode>,
    expression: Readonly<Rule.Node>,
    state: Readonly<TrackedReferenceState>
): boolean {
    const searchedNodes = new Set<Rule.Node>();

    function holdsCallback(node: Readonly<Rule.Node>): boolean {
        if (searchedNodes.has(node)) {
            return false;
        }
        searchedNodes.add(node);
        const nestedValues = getContainedValues(findCurrentValue(sourceCode, node) ?? node).map(asRuleNode);
        return getTrackedContainerPropertiesFromExpression(sourceCode, node, state) !== undefined ||
            nestedValues.some(holdsCallback);
    }

    return isTrackedCallbackExpression(sourceCode, expression, state) || holdsCallback(expression);
}
