import type { Rule, SourceCode } from 'eslint';
import { isIdentifier } from './ast/node-types.ts';
import { asRuleNode } from './ast/rule-node.ts';
import { getStaticPropertyName } from './ast/static-property-name.ts';
import {
    clearTrackedBinding,
    getTrackedBinding,
    getTrackedContainerPropertiesFromExpression,
    type TrackedBinding,
    type TrackedReferenceState
} from './tracked-callback-reference-state.ts';

export type DestructuringAssignment = {
    readonly propertyName: string | undefined;
    readonly source: Rule.Node;
    readonly target: TrackedBinding;
};

function getAssignmentTarget(pattern: Rule.Node): Rule.Node {
    return pattern.type === 'AssignmentPattern' ? asRuleNode(pattern.left) : pattern;
}

export function getDestructuringAssignments(
    sourceCode: Readonly<SourceCode>,
    pattern: Rule.Node,
    source: Rule.Node
): readonly DestructuringAssignment[] {
    function assignProperty(
        propertyPattern: Rule.Node,
        propertyName: string | undefined
    ): readonly DestructuringAssignment[] {
        const target = getAssignmentTarget(propertyPattern);
        return isIdentifier(target)
            ? [ { propertyName, source, target: getTrackedBinding(sourceCode, target) } ]
            : [];
    }

    if (pattern.type === 'ArrayPattern') {
        return pattern.elements.flatMap(function (element, index) {
            return element === null ? [] : assignProperty(asRuleNode(element), String(index));
        });
    }
    if (pattern.type !== 'ObjectPattern') {
        return [];
    }
    return pattern.properties.flatMap(function (property) {
        return property.type === 'Property'
            ? assignProperty(asRuleNode(property.value), getStaticPropertyName(sourceCode, property))
            : [];
    });
}

export function applyDestructuredValue(
    sourceCode: Readonly<SourceCode>,
    state: Readonly<TrackedReferenceState>,
    assignment: Readonly<DestructuringAssignment>
): TrackedReferenceState {
    const { propertyName, source, target } = assignment;
    const clearedState = clearTrackedBinding(state, target);
    const properties: ReadonlySet<string | undefined> | undefined = getTrackedContainerPropertiesFromExpression(
        sourceCode,
        source,
        state
    );
    return properties?.has(propertyName) === true
        ? { ...clearedState, aliasBindings: new Set([ ...clearedState.aliasBindings, target ]) }
        : clearedState;
}
