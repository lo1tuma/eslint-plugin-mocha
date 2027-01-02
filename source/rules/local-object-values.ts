import type { Rule, SourceCode } from 'eslint';
import {
    type AssignedProperty,
    findSettledProperties,
    getAssignedProperties,
    writesProperty
} from '../ast/assigned-properties.ts';
import { findCurrentValue } from '../ast/current-value.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { getStaticPropertyName } from '../ast/static-property-name.ts';
import { type ClassMember, findAccessibleMembers } from '../ast/class-members.ts';
import { resolveThisObject } from '../ast/this-object.ts';

type Identifier = Extract<Rule.Node, { readonly type: 'Identifier'; }>;
type MemberExpression = Extract<Rule.Node, { readonly type: 'MemberExpression'; }>;
type ObjectExpression = Extract<Rule.Node, { readonly type: 'ObjectExpression'; }>;
type ObjectMember = ClassMember | Readonly<ObjectExpression['properties'][number]>;
type Property = Exclude<ObjectMember, { readonly type: 'SpreadElement'; }>;

const callableKinds: ReadonlySet<string> = new Set([ 'constructor', 'init', 'method' ]);

function getValue(property: AssignedProperty): Rule.Node {
    return property.value;
}

export function findAssignedPropertyValues(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<Identifier>
): readonly Rule.Node[] {
    return getAssignedProperties(sourceCode, node).map(getValue);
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

function findVariablePropertyValues(
    sourceCode: Readonly<SourceCode>,
    object: Readonly<Identifier>,
    node: Readonly<MemberExpression>
): readonly Rule.Node[] {
    const propertyName = getStaticPropertyName(sourceCode, node);
    const definedValues = getDefinedPropertyValues(sourceCode, findCurrentValue(sourceCode, object), propertyName);
    const properties = findSettledProperties(sourceCode, object, node, writesProperty(sourceCode, propertyName));
    if (properties !== null) {
        return [ ...definedValues, ...properties.map(getValue) ].slice(-1);
    }
    const assignedValues = getAssignedProperties(sourceCode, object).flatMap(function ({ name, value }) {
        return name === propertyName ? value : [];
    });
    return [ ...definedValues, ...assignedValues ];
}

function getPropertyValues(
    sourceCode: Readonly<SourceCode>,
    object: Readonly<Rule.Node>,
    node: Readonly<MemberExpression>
): readonly Rule.Node[] {
    return object.type === 'Identifier'
        ? findVariablePropertyValues(sourceCode, object, node)
        : getDefinedPropertyValues(sourceCode, object, getStaticPropertyName(sourceCode, node));
}

export function findPropertyValues(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<MemberExpression>
): readonly Rule.Node[] {
    const propertyName = getStaticPropertyName(sourceCode, node);
    const object = resolveThisObject(sourceCode, asRuleNode(node.object));
    const storedObjects = object.type === 'MemberExpression' ? findPropertyValues(sourceCode, object) : [ object ];
    return storedObjects.flatMap(function (storedObject) {
        const values = getPropertyValues(sourceCode, storedObject, node);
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
