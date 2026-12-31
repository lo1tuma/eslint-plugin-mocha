import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, Scope, SourceCode } from 'eslint';
import { findCurrentValue, isInDeclaringBlock } from '../ast/current-value.ts';
import { getParentNode } from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { getLastOrThrow } from '../list.ts';
import { getStaticPropertyName } from '../tracked-callback-reference-state.ts';
import { type ClassMember, findAccessibleMembers } from './class-members.ts';

type Identifier = Extract<Rule.Node, { readonly type: 'Identifier'; }>;
type MemberExpression = Extract<Rule.Node, { readonly type: 'MemberExpression'; }>;
type NewExpression = Extract<Rule.Node, { readonly type: 'NewExpression'; }>;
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
    propertyName: string
): property is Property {
    return property.type !== 'SpreadElement' && getStaticPropertyName(sourceCode, property) === propertyName &&
        (property.type === 'PropertyDefinition' || callableKinds.has(property.kind));
}

function getDefinedPropertyValues(
    sourceCode: Readonly<SourceCode>,
    object: Readonly<Rule.Node> | null,
    propertyName: string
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
    object: Readonly<Rule.Node> | null,
    propertyName: string
): readonly Rule.Node[] {
    if (object?.type !== 'Identifier') {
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

export function findPropertyValue(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<MemberExpression>
): Rule.Node | null {
    const propertyName = getStaticPropertyName(sourceCode, node);
    if (propertyName === undefined) {
        return null;
    }
    const object = asRuleNode(node.object);
    const storedObject = object.type === 'MemberExpression' ? findPropertyValue(sourceCode, object) : object;
    const values = getPropertyValues(sourceCode, storedObject, propertyName);
    return values.length === 1 ? getLastOrThrow(values) : null;
}

export function findConstructors(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<NewExpression>
): readonly Rule.Node[] {
    return getDefinedPropertyValues(sourceCode, node, 'constructor');
}
