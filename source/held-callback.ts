import type { Rule, SourceCode } from 'eslint';
import { findMemberValues, isClass } from './ast/class-members.ts';
import { getContainedValues } from './ast/contained-values.ts';
import { findCurrentValue } from './ast/current-value.ts';
import { asRuleNode } from './ast/rule-node.ts';
import { findPropertyValuesAfterChanges, findUnchangedValue } from './ast/unchanged-value.ts';
import {
    getTrackedContainerPropertiesFromExpression,
    isTrackedCallbackExpression,
    type TrackedReferenceState
} from './tracked-callback-reference-state.ts';

function findHeldValues(sourceCode: Readonly<SourceCode>, node: Readonly<Rule.Node>): readonly Rule.Node[] {
    const value = findCurrentValue(sourceCode, node) ?? node;
    return [
        ...getContainedValues(value).map(asRuleNode),
        ...findMemberValues(sourceCode, value),
        ...findPropertyValuesAfterChanges(sourceCode, node),
        findUnchangedValue(sourceCode, node) ?? node
    ];
}

function findMembersAndProperties(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<Rule.Node>
): readonly Rule.Node[] {
    const value = findCurrentValue(sourceCode, node) ?? node;
    const members = findMemberValues(sourceCode, value).filter(function () {
        return isClass(value);
    });
    return [ ...members, ...findPropertyValuesAfterChanges(sourceCode, node) ];
}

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
        return getTrackedContainerPropertiesFromExpression(sourceCode, node, state) !== undefined ||
            findHeldValues(sourceCode, node).some(holdsCallback) ||
            findMembersAndProperties(sourceCode, node).some(isCallback);
    }

    return isCallback(expression) || holdsCallback(expression);
}
