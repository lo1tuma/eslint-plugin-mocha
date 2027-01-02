import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, Scope, SourceCode } from 'eslint';
import { findCurrentValue, isInDeclaringBlock } from '../ast/current-value.ts';
import { getParentNode } from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { getStaticPropertyName } from '../ast/static-property-name.ts';
import { type ClassMember, findAccessibleMembers } from '../ast/class-members.ts';
import { resolveThisObject } from '../ast/this-object.ts';

type Identifier = Extract<Rule.Node, { readonly type: 'Identifier'; }>;
type MemberExpression = Extract<Rule.Node, { readonly type: 'MemberExpression'; }>;
type ObjectExpression = Extract<Rule.Node, { readonly type: 'ObjectExpression'; }>;
type ObjectMember = ClassMember | Readonly<ObjectExpression['properties'][number]>;
type Property = Exclude<ObjectMember, { readonly type: 'SpreadElement'; }>;
type AssignedProperty = { readonly name: string | undefined; readonly value: Rule.Node; };

const callableKinds: ReadonlySet<string> = new Set([ 'constructor', 'init', 'method' ]);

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
    const property = { name: getStaticPropertyName(sourceCode, left), value: asRuleNode(right) };
    return operator === '=' && Object.is(left.object, object) && isInDeclaringBlock(variable, assignment)
        ? property
        : null;
}

function getAssignedProperties(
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

export function findAssignedPropertyValues(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<Identifier>
): readonly Rule.Node[] {
    return getAssignedProperties(sourceCode, node).map(function ({ value }) {
        return value;
    });
}

function isPropertyWithName(
    sourceCode: Readonly<SourceCode>,
    property: ObjectMember,
    propertyName: string | undefined
): property is Property {
    return property.type !== 'SpreadElement' && getStaticPropertyName(sourceCode, property) === propertyName &&
        (property.type === 'PropertyDefinition' || callableKinds.has(property.kind));
}

function getDefinedPropertyValues(
    sourceCode: Readonly<SourceCode>,
    object: Readonly<Rule.Node> | null,
    propertyName: string | undefined
): readonly Rule.Node[] {
    const properties = object?.type === 'ObjectExpression'
        ? object.properties
        : findAccessibleMembers(sourceCode, object);
    return properties.flatMap(function (property) {
        return isPropertyWithName(sourceCode, property, propertyName) ? asRuleNode(property.value) : [];
    });
}

function getPropertyValues(
    sourceCode: Readonly<SourceCode>,
    object: Readonly<Rule.Node>,
    propertyName: string | undefined
): readonly Rule.Node[] {
    if (object.type !== 'Identifier') {
        return getDefinedPropertyValues(sourceCode, object, propertyName);
    }
    const assignedValues = getAssignedProperties(sourceCode, object).flatMap(function ({ name, value }) {
        return name === propertyName ? value : [];
    });
    return [
        ...getDefinedPropertyValues(sourceCode, findCurrentValue(sourceCode, object), propertyName),
        ...assignedValues
    ];
}

export function findPropertyValues(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<MemberExpression>
): readonly Rule.Node[] {
    const propertyName = getStaticPropertyName(sourceCode, node);
    const object = resolveThisObject(sourceCode, asRuleNode(node.object));
    const storedObjects = object.type === 'MemberExpression' ? findPropertyValues(sourceCode, object) : [ object ];
    return storedObjects.flatMap(function (storedObject) {
        const values = getPropertyValues(sourceCode, storedObject, propertyName);
        return values.filter(function isPossibleValue() {
            return propertyName !== undefined && (values.length === 1 || storedObject.type === 'ThisExpression');
        });
    });
}

export function findConstructors(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<Rule.Node>
): readonly Rule.Node[] {
    return getDefinedPropertyValues(sourceCode, node, 'constructor');
}
