import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, SourceCode } from 'eslint';
import { findConstantValue } from './ast/constant-value.ts';
import { getContainedValues } from './ast/contained-values.ts';
import { asRuleNode } from './ast/rule-node.ts';
import {
    getTrackedContainerPropertiesFromExpression,
    isTrackedCallbackExpression,
    type TrackedReferenceState
} from './tracked-callback-reference-state.ts';

function findStoredValue(sourceCode: Readonly<SourceCode>, node: Readonly<Rule.Node>): Rule.Node | null {
    const variable = node.type === 'Identifier' ? findVariable(sourceCode.getScope(node), node.name) : null;
    return variable === null ? null : findConstantValue(variable);
}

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
        const nestedValues = getContainedValues(findStoredValue(sourceCode, node) ?? node).map(asRuleNode);
        return getTrackedContainerPropertiesFromExpression(sourceCode, node, state) !== undefined ||
            nestedValues.some(holdsCallback);
    }

    return isTrackedCallbackExpression(sourceCode, expression, state) || holdsCallback(expression);
}
