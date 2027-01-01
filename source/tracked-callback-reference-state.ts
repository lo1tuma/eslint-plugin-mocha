import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, Scope, SourceCode } from 'eslint';
import { findConstantValue, isNeverReassigned } from './ast/constant-value.ts';
import { type ClassMember, findAccessibleFields } from './ast/class-members.ts';
import { findCurrentValue } from './ast/current-value.ts';
import { asRuleNode } from './ast/rule-node.ts';
import { getStaticPropertyName, type MemberExpressionLike } from './ast/static-property-name.ts';
import { getLastOrThrow } from './list.ts';

type IdentifierNode = Readonly<Parameters<Exclude<Rule.RuleListener['Identifier'], undefined>>[0]>;
type ObjectExpressionNode = Readonly<Parameters<Exclude<Rule.RuleListener['ObjectExpression'], undefined>>[0]>;
type IdentifierLike = Readonly<Pick<IdentifierNode, 'name' | 'type'>>;
type ObjectElement = Readonly<ObjectExpressionNode['properties'][number]>;
type ObjectProperty = Exclude<ObjectElement, { readonly type: 'SpreadElement'; }>;

const dynamicPropertyName = '<dynamic>';
const bindingMethodNames: ReadonlySet<string | undefined> = new Set([ 'bind' ]);
const callingMethodNames: ReadonlySet<string | undefined> = new Set([ 'apply', 'call' ]);

export type TrackedBinding = Readonly<Scope.Variable> | string;
export type TrackedReferenceState = {
    readonly aliasBindings: ReadonlySet<TrackedBinding>;
    readonly containerPropertiesByBinding: ReadonlyMap<TrackedBinding, ReadonlySet<string>>;
};
export type PendingPathState = {
    readonly aliasBindings: ReadonlySet<TrackedBinding>;
    readonly containerPropertiesByBinding: ReadonlyMap<TrackedBinding, ReadonlySet<string>>;
    readonly hasUnhandledPath: boolean;
};

type BindingAndProperty = {
    readonly binding: TrackedBinding;
    readonly propertyName: string | undefined;
};
type ContainerPropertyAssignment = {
    readonly propertyName: string | undefined;
    readonly source: Readonly<Rule.Node> | null;
    readonly target: TrackedBinding;
};
type NonEmptyPendingPathStates = readonly [Readonly<PendingPathState>, ...Readonly<PendingPathState>[]];
type NonEmptyReferenceStates = readonly [Readonly<TrackedReferenceState>, ...Readonly<TrackedReferenceState>[]];

function findAliasedVariable(
    sourceCode: Readonly<SourceCode>,
    value: Readonly<Rule.Node> | null
): Scope.Variable | null {
    const aliased = value?.type === 'Identifier' ? findVariable(sourceCode.getScope(value), value.name) : null;
    return aliased !== null && isNeverReassigned(aliased) ? aliased : null;
}

function resolveConstantAlias(
    sourceCode: Readonly<SourceCode>,
    variable: Readonly<Scope.Variable>
): Readonly<Scope.Variable> {
    const visited = new Set<Readonly<Scope.Variable>>();
    let current: Readonly<Scope.Variable> | null = variable;
    while (current !== null && !visited.has(current)) {
        visited.add(current);
        current = findAliasedVariable(sourceCode, findConstantValue(current));
    }
    return getLastOrThrow(Array.from(visited));
}

function isAssignedOnce(variable: Readonly<Scope.Variable>): boolean {
    const assignments = variable.references.filter(function (reference) {
        return reference.isWrite();
    });
    return assignments.length === 1;
}

export function getTrackedBinding(sourceCode: Readonly<SourceCode>, node: IdentifierLike): TrackedBinding {
    const identifier = asRuleNode(node);
    const variable = findVariable(sourceCode.getScope(identifier), node.name);
    if (variable === null) {
        return node.name;
    }
    const value = isAssignedOnce(variable) ? findCurrentValue(sourceCode, identifier) : null;
    return resolveConstantAlias(sourceCode, findAliasedVariable(sourceCode, value) ?? variable);
}

function hasPendingPathStates(
    states: readonly Readonly<PendingPathState>[]
): states is NonEmptyPendingPathStates {
    return states.length > 0;
}

export function getMemberExpressionBindingAndProperty(
    sourceCode: Readonly<SourceCode>,
    node: MemberExpressionLike
): Readonly<BindingAndProperty> | undefined {
    if (node.object.type !== 'Identifier') {
        return undefined;
    }

    return {
        binding: getTrackedBinding(sourceCode, node.object),
        propertyName: getStaticPropertyName(sourceCode, node)
    };
}

export function createHandledPendingPathState(): PendingPathState {
    return {
        aliasBindings: new Set(),
        containerPropertiesByBinding: new Map(),
        hasUnhandledPath: false
    };
}

export function createInitialPendingPathState(callbackBinding: TrackedBinding): PendingPathState {
    return {
        aliasBindings: new Set([ callbackBinding ]),
        containerPropertiesByBinding: new Map(),
        hasUnhandledPath: true
    };
}

export function cloneTrackedContainerProperties(
    containerPropertiesByBinding: ReadonlyMap<TrackedBinding, ReadonlySet<string>>
): Map<TrackedBinding, Set<string>> {
    return new Map(
        Array.from(containerPropertiesByBinding, function ([ binding, properties ]) {
            return [ binding, new Set(properties) ] as const;
        })
    );
}

export function clonePendingPathState(state: Readonly<PendingPathState>): PendingPathState {
    return {
        aliasBindings: new Set(state.aliasBindings),
        containerPropertiesByBinding: cloneTrackedContainerProperties(state.containerPropertiesByBinding),
        hasUnhandledPath: state.hasUnhandledPath
    };
}

export function haveSameTrackedBindings(
    left: ReadonlySet<TrackedBinding>,
    right: ReadonlySet<TrackedBinding>
): boolean {
    if (left.size !== right.size) {
        return false;
    }

    return Array.from(left).every(function (binding) {
        return right.has(binding);
    });
}

export function haveSameTrackedContainerProperties(
    left: ReadonlyMap<TrackedBinding, ReadonlySet<string>>,
    right: ReadonlyMap<TrackedBinding, ReadonlySet<string>>
): boolean {
    if (left.size !== right.size) {
        return false;
    }

    return Array.from(left).every(function ([ binding, properties ]) {
        const otherProperties = right.get(binding);

        if (properties.size !== otherProperties?.size) {
            return false;
        }

        return Array.from(properties).every(function (property) {
            return otherProperties.has(property);
        });
    });
}

export function haveSamePendingPathStates(
    left: Readonly<PendingPathState>,
    right: Readonly<PendingPathState>
): boolean {
    return left.hasUnhandledPath === right.hasUnhandledPath &&
        haveSameTrackedBindings(left.aliasBindings, right.aliasBindings) &&
        haveSameTrackedContainerProperties(
            left.containerPropertiesByBinding,
            right.containerPropertiesByBinding
        );
}

function intersectBindingSets(states: NonEmptyReferenceStates): Set<TrackedBinding> {
    const [ firstState, ...otherStates ] = states;
    const bindings = new Set(firstState.aliasBindings);

    for (const binding of Array.from(bindings)) {
        const isSharedBinding = otherStates.every(function (state) {
            return state.aliasBindings.has(binding);
        });

        if (!isSharedBinding) {
            bindings.delete(binding);
        }
    }

    return bindings;
}

function sharedPropertiesForBinding(
    binding: TrackedBinding,
    firstProperties: ReadonlySet<string>,
    otherStates: readonly Readonly<TrackedReferenceState>[]
): Set<string> {
    const sharedProperties = new Set(firstProperties);

    for (const property of Array.from(sharedProperties)) {
        const isSharedProperty = otherStates.every(function (state) {
            return state.containerPropertiesByBinding.get(binding)?.has(property) === true;
        });

        if (!isSharedProperty) {
            sharedProperties.delete(property);
        }
    }

    return sharedProperties;
}

function intersectTrackedContainerPropertiesByBinding(
    states: NonEmptyReferenceStates
): Map<TrackedBinding, Set<string>> {
    const [ firstState, ...otherStates ] = states;
    const sharedPropertiesByBinding = new Map<TrackedBinding, Set<string>>();

    for (const [ binding, properties ] of firstState.containerPropertiesByBinding) {
        const sharedProperties = sharedPropertiesForBinding(binding, properties, otherStates);

        if (sharedProperties.size > 0) {
            sharedPropertiesByBinding.set(binding, sharedProperties);
        }
    }

    return sharedPropertiesByBinding;
}

export function intersectReferenceStates(states: NonEmptyReferenceStates): TrackedReferenceState {
    return {
        aliasBindings: intersectBindingSets(states),
        containerPropertiesByBinding: intersectTrackedContainerPropertiesByBinding(states)
    };
}

export function mergeIncomingPendingPathStates(
    previousStates: readonly Readonly<PendingPathState>[]
): PendingPathState {
    const unhandledStates = previousStates.filter(function (state) {
        return state.hasUnhandledPath;
    });

    if (!hasPendingPathStates(unhandledStates)) {
        return createHandledPendingPathState();
    }

    return { ...intersectReferenceStates(unhandledStates), hasUnhandledPath: true };
}

function getContainerProperties(
    state: Readonly<TrackedReferenceState>,
    binding: TrackedBinding
): ReadonlySet<string> | undefined {
    return state.containerPropertiesByBinding.get(binding);
}

function isTrackedPropertyAccess(
    sourceCode: Readonly<SourceCode>,
    node: MemberExpressionLike,
    state: Readonly<TrackedReferenceState>
): boolean {
    const bindingAndProperty = getMemberExpressionBindingAndProperty(sourceCode, node);

    if (bindingAndProperty === undefined) {
        return false;
    }

    const properties = getContainerProperties(state, bindingAndProperty.binding);

    if (properties === undefined) {
        return false;
    }

    if (bindingAndProperty.propertyName === undefined) {
        return properties.has(dynamicPropertyName);
    }

    return properties.has(bindingAndProperty.propertyName);
}

function findMethodOwner(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<Rule.Node>,
    methodNames: ReadonlySet<string | undefined>
): Rule.Node | null {
    return node.type === 'MemberExpression' && methodNames.has(getStaticPropertyName(sourceCode, node))
        ? asRuleNode(node.object)
        : null;
}

export function findBoundFunction(sourceCode: Readonly<SourceCode>, node: Readonly<Rule.Node>): Rule.Node | null {
    return node.type === 'CallExpression'
        ? findMethodOwner(sourceCode, asRuleNode(node.callee), bindingMethodNames)
        : null;
}

export function findInvokedFunction(sourceCode: Readonly<SourceCode>, callee: Readonly<Rule.Node>): Rule.Node | null {
    return findMethodOwner(sourceCode, callee, callingMethodNames);
}

function getReferencedValue(sourceCode: Readonly<SourceCode>, node: Readonly<Rule.Node>): Readonly<Rule.Node> {
    if (node.type === 'SequenceExpression') {
        return getReferencedValue(sourceCode, asRuleNode(getLastOrThrow(node.expressions)));
    }
    const boundFunction = findBoundFunction(sourceCode, node);
    return boundFunction === null ? node : getReferencedValue(sourceCode, boundFunction);
}

function findAccessedFieldValue(sourceCode: Readonly<SourceCode>, node: Readonly<Rule.Node>): Rule.Node | null {
    if (node.type !== 'MemberExpression') {
        return null;
    }
    const propertyName = getStaticPropertyName(sourceCode, node);
    const accessedField = findAccessibleFields(sourceCode, asRuleNode(node.object)).find(function (field) {
        return getStaticPropertyName(sourceCode, field) === propertyName;
    });
    return accessedField === undefined ? null : asRuleNode(accessedField.value);
}

function isTrackedReference(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<Rule.Node>,
    state: Readonly<TrackedReferenceState>
): boolean {
    const value = getReferencedValue(sourceCode, node);
    if (value.type === 'Identifier') {
        return state.aliasBindings.has(getTrackedBinding(sourceCode, value));
    }

    return value.type === 'MemberExpression' && isTrackedPropertyAccess(sourceCode, value, state);
}

export function isTrackedCallbackExpression(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<Rule.Node>,
    state: Readonly<TrackedReferenceState>
): boolean {
    const fieldValue = findAccessedFieldValue(sourceCode, getReferencedValue(sourceCode, node));
    return isTrackedReference(sourceCode, node, state) ||
        fieldValue !== null && isTrackedReference(sourceCode, fieldValue, state);
}

export function isTrackedCallbackCallee(
    sourceCode: Readonly<SourceCode>,
    callee: Readonly<Rule.Node>,
    state: Readonly<TrackedReferenceState>
): boolean {
    const calledFunction = findInvokedFunction(sourceCode, callee);
    return isTrackedCallbackExpression(sourceCode, callee, state) ||
        calledFunction !== null && isTrackedCallbackExpression(sourceCode, calledFunction, state);
}

function collectTrackedCallbackNames(
    sourceCode: Readonly<SourceCode>,
    properties: readonly (ClassMember | ObjectProperty)[],
    state: Readonly<TrackedReferenceState>
): Set<string> {
    const trackedNames = new Set<string>();

    properties.forEach(function collectTrackedCallbackName(property) {
        const propertyName = getStaticPropertyName(sourceCode, property);
        const isTrackedCallback = propertyName !== undefined &&
            isTrackedCallbackExpression(sourceCode, asRuleNode(property.value), state);

        if (isTrackedCallback) {
            trackedNames.add(propertyName);
        }
    });

    return trackedNames;
}

function isInitializedProperty(element: ObjectElement): element is ObjectProperty {
    return element.type === 'Property' && element.kind === 'init';
}

function collectTrackedCallbackObjectProperties(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<ObjectExpressionNode>,
    state: Readonly<TrackedReferenceState>
): Set<string> {
    return collectTrackedCallbackNames(sourceCode, node.properties.filter(isInitializedProperty), state);
}

function collectTrackedCallbackElements(
    sourceCode: Readonly<SourceCode>,
    node: Extract<Readonly<Rule.Node>, { readonly type: 'ArrayExpression'; }>,
    state: Readonly<TrackedReferenceState>
): Set<string> {
    const positions = node.elements.flatMap(function (element, index) {
        const isTracked = element !== null && isTrackedCallbackExpression(sourceCode, asRuleNode(element), state);
        return isTracked ? String(index) : [];
    });
    return new Set(positions);
}

function collectTrackedCallbackProperties(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<Rule.Node>,
    state: Readonly<TrackedReferenceState>
): Set<string> {
    if (node.type === 'ObjectExpression') {
        return collectTrackedCallbackObjectProperties(sourceCode, node, state);
    }

    return node.type === 'ArrayExpression'
        ? collectTrackedCallbackElements(sourceCode, node, state)
        : collectTrackedCallbackNames(sourceCode, findAccessibleFields(sourceCode, node), state);
}

export function getTrackedContainerPropertiesFromExpression(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<Rule.Node>,
    state: Readonly<TrackedReferenceState>
): Set<string> | undefined {
    if (node.type === 'Identifier') {
        const properties = getContainerProperties(state, getTrackedBinding(sourceCode, node));

        return properties === undefined ? undefined : new Set(properties);
    }

    const trackedProperties = collectTrackedCallbackProperties(sourceCode, node, state);
    return trackedProperties.size > 0 ? trackedProperties : undefined;
}

export function clearTrackedBinding(
    state: Readonly<TrackedReferenceState>,
    target: TrackedBinding
): TrackedReferenceState {
    return {
        aliasBindings: new Set(
            Array.from(state.aliasBindings).filter(function (binding) {
                return binding !== target;
            })
        ),
        containerPropertiesByBinding: new Map(
            Array.from(state.containerPropertiesByBinding).filter(function ([ binding ]) {
                return binding !== target;
            })
        )
    };
}

export function applyBindingSourceValue(
    sourceCode: Readonly<SourceCode>,
    state: Readonly<PendingPathState>,
    source: Readonly<Rule.Node> | null,
    target: TrackedBinding
): PendingPathState {
    const clearedState = { ...state, ...clearTrackedBinding(state, target) };

    if (source === null) {
        return clearedState;
    }

    if (isTrackedCallbackExpression(sourceCode, source, state)) {
        return {
            ...clearedState,
            aliasBindings: new Set([ ...clearedState.aliasBindings, target ])
        };
    }

    const containerProperties = getTrackedContainerPropertiesFromExpression(sourceCode, source, state);

    if (containerProperties !== undefined) {
        return {
            ...clearedState,
            containerPropertiesByBinding: new Map([
                ...clearedState.containerPropertiesByBinding,
                [ target, containerProperties ]
            ])
        };
    }

    return clearedState;
}

function nextPropertiesForAssignment(
    currentProperties: ReadonlySet<string> | undefined,
    propertyName: string | undefined
): Set<string> {
    const nextProperties = new Set(currentProperties);

    if (propertyName === undefined) {
        nextProperties.clear();
    } else {
        nextProperties.delete(propertyName);
    }

    return nextProperties;
}

export function applyContainerPropertyAssignment(
    sourceCode: Readonly<SourceCode>,
    state: Readonly<PendingPathState>,
    assignment: Readonly<ContainerPropertyAssignment>
): PendingPathState {
    const { propertyName, source, target } = assignment;
    const nextState = clonePendingPathState(state);
    const nextProperties = nextPropertiesForAssignment(
        nextState.containerPropertiesByBinding.get(target),
        propertyName
    );
    const shouldTrackProperty = source !== null &&
        isTrackedCallbackExpression(sourceCode, source, nextState);

    if (shouldTrackProperty) {
        return {
            ...nextState,
            containerPropertiesByBinding: new Map([
                ...nextState.containerPropertiesByBinding,
                [ target, new Set([ ...nextProperties, propertyName ?? dynamicPropertyName ]) ]
            ])
        };
    }

    if (nextProperties.size > 0) {
        return {
            ...nextState,
            containerPropertiesByBinding: new Map([
                ...nextState.containerPropertiesByBinding,
                [ target, nextProperties ]
            ])
        };
    }

    return {
        ...nextState,
        containerPropertiesByBinding: new Map(
            Array.from(nextState.containerPropertiesByBinding).filter(function ([ binding ]) {
                return binding !== target;
            })
        )
    };
}
