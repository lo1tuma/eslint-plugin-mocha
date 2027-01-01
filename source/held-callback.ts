import type { Rule, SourceCode } from 'eslint';
import { findMemberValues, isClass } from './ast/class-members.ts';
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

    function isCallback(node: Readonly<Rule.Node>): boolean {
        return isTrackedCallbackExpression(sourceCode, node, state);
    }

    function holdsCallback(node: Readonly<Rule.Node>): boolean {
        if (searchedNodes.has(node)) {
            return false;
        }
        searchedNodes.add(node);
        const value = findCurrentValue(sourceCode, node) ?? node;
        const memberValues = findMemberValues(sourceCode, value);
        return getTrackedContainerPropertiesFromExpression(sourceCode, node, state) !== undefined ||
            [ ...getContainedValues(value).map(asRuleNode), ...memberValues ].some(holdsCallback) ||
            isClass(value) && memberValues.some(isCallback);
    }

    return isCallback(expression) || holdsCallback(expression);
}
