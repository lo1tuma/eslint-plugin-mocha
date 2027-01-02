import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, Scope, SourceCode } from 'eslint';
import { findCurrentValue, isInDeclaringBlock } from './current-value.ts';
import { expectNodeRange } from './node-location.ts';
import { getParentNode } from './node-types.ts';
import { asRuleNode } from './rule-node.ts';
import { getStaticPropertyName } from './static-property-name.ts';

type Identifier = Extract<Rule.Node, { readonly type: 'Identifier'; }>;
export type MemberExpression = Extract<Rule.Node, { readonly type: 'MemberExpression'; }>;
export type MemberCheck = (member: Readonly<MemberExpression>) => boolean;
export type AssignedProperty = {
    readonly name: string | undefined;
    readonly object: Rule.Node;
    readonly value: Rule.Node;
};

const storingTypes: ReadonlySet<string> = new Set([ 'AssignmentExpression', 'VariableDeclarator' ]);

export function isWritten(member: Readonly<Rule.Node>): boolean {
    const parent = getParentNode(member);
    if (parent.type === 'MemberExpression') {
        return isWritten(parent);
    }
    if (parent.type === 'UnaryExpression') {
        return parent.operator === 'delete';
    }
    if (parent.type === 'AssignmentExpression') {
        return Object.is(parent.left, member);
    }
    return parent.type === 'UpdateExpression';
}

function findAssignedProperty(
    sourceCode: Readonly<SourceCode>,
    variable: Readonly<Scope.Variable>,
    object: Rule.Node
): AssignedProperty | null {
    const assignment = getParentNode(getParentNode(object));
    if (assignment.type !== 'AssignmentExpression' || assignment.left.type !== 'MemberExpression') {
        return null;
    }
    const { left, operator, right } = assignment;
    const property = { name: getStaticPropertyName(sourceCode, left), object, value: asRuleNode(right) };
    return operator === '=' && Object.is(left.object, object) && isInDeclaringBlock(variable, assignment)
        ? property
        : null;
}

export function getAssignedProperties(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<Identifier>
): readonly AssignedProperty[] {
    const variable = findVariable(sourceCode.getScope(node), node.name);
    if (variable === null) {
        return [];
    }
    const { references } = variable;
    const object = findCurrentValue(sourceCode, node);
    if (object === null) {
        return [];
    }
    return references
        .filter(function ({ identifier }) {
            return Object.is(findCurrentValue(sourceCode, asRuleNode(identifier)), object);
        })
        .map(function ({ identifier }) {
            return findAssignedProperty(sourceCode, variable, asRuleNode(identifier));
        })
        .filter(function isAssigned(property) {
            return property !== null;
        });
}

export function writesProperty(sourceCode: Readonly<SourceCode>, propertyName: string | undefined): MemberCheck {
    return function (member) {
        return isWritten(member) && [ propertyName, undefined ].includes(getStaticPropertyName(sourceCode, member));
    };
}

export function findChangingReferences(
    variable: Readonly<Scope.Variable> | null,
    changesValue: MemberCheck
): readonly Scope.Reference[] {
    const references = variable?.references ?? [];
    return references.filter(function (reference) {
        const parent = getParentNode(asRuleNode(reference.identifier));
        return parent.type === 'MemberExpression'
            ? changesValue(parent)
            : storingTypes.has(parent.type) && reference.isRead();
    });
}

function isEvaluatedBefore(value: Readonly<Rule.Node>, node: Readonly<Rule.Node>): boolean {
    const [ , valueEnd ] = expectNodeRange(value);
    const [ , nodeEnd ] = expectNodeRange(node);
    return valueEnd < nodeEnd;
}

function isInSameFunction(
    sourceCode: Readonly<SourceCode>,
    first: Readonly<Rule.Node>,
    second: Readonly<Rule.Node>
): boolean {
    return Object.is(sourceCode.getScope(first).variableScope, sourceCode.getScope(second).variableScope);
}

function isInside(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<Rule.Node>,
    container: Readonly<Rule.Node>
): boolean {
    return sourceCode.getAncestors(node).includes(container);
}

function findUses(
    sourceCode: Readonly<SourceCode>,
    object: Readonly<Identifier>
): readonly Rule.Node[] {
    const assignedObjects = new Set(
        getAssignedProperties(sourceCode, object).map(function (property) {
            return property.object;
        })
    );
    const references = findVariable(sourceCode.getScope(object), object.name)?.references ?? [];
    return references
        .filter(function (reference) {
            return reference.isRead();
        })
        .map(function ({ identifier }) {
            return asRuleNode(identifier);
        })
        .filter(function (identifier) {
            return !assignedObjects.has(identifier);
        });
}

function findEarliestReads(
    sourceCode: Readonly<SourceCode>,
    object: Readonly<Identifier>,
    node: Readonly<Rule.Node>
): readonly Rule.Node[] {
    const uses = findUses(sourceCode, object);
    const definition = findCurrentValue(sourceCode, object);
    if (definition === null || !isInside(sourceCode, node, definition)) {
        return [ node ];
    }
    return uses.filter(function (use) {
        return !isInside(sourceCode, use, definition);
    });
}

export function findSettledProperties(
    sourceCode: Readonly<SourceCode>,
    object: Readonly<Identifier>,
    node: Readonly<Rule.Node>,
    changesValue: MemberCheck
): readonly AssignedProperty[] | null {
    const variable = findVariable(sourceCode.getScope(object), object.name);
    const changedObjects = new Set(
        findChangingReferences(variable, changesValue).map(function ({ identifier }) {
            return asRuleNode(identifier);
        })
    );
    const properties = getAssignedProperties(sourceCode, object).filter(function (property) {
        return changedObjects.has(property.object);
    });
    const reads = findEarliestReads(sourceCode, object, node);

    function isAssignedBeforeReads(property: AssignedProperty): boolean {
        return reads.every(function (read) {
            return isEvaluatedBefore(property.value, read);
        });
    }

    const isSettled = properties.every(function (property) {
        return property.name !== undefined &&
            (isAssignedBeforeReads(property) || isInSameFunction(sourceCode, property.object, node));
    });
    return isSettled && changedObjects.size === properties.length ? properties.filter(isAssignedBeforeReads) : null;
}
