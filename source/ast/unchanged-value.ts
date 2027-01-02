import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, Scope, SourceCode } from 'eslint';
import {
    findChangingReferences,
    findSettledProperties,
    isWritten,
    type MemberCheck,
    type MemberExpression,
    writesProperty
} from './assigned-properties.ts';
import { type ClassMember, findAccessibleFields } from './class-members.ts';
import { isNeverReassigned } from './constant-value.ts';
import { findCurrentValue } from './current-value.ts';
import { asRuleNode } from './rule-node.ts';
import { getStaticPropertyName } from './static-property-name.ts';
import { resolveThisObject } from './this-object.ts';

type ObjectExpression = Extract<Rule.Node, { readonly type: 'ObjectExpression'; }>;
type Property = Extract<ObjectExpression['properties'][number], { readonly type: 'Property'; }>;

function findIdentifiedVariable(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<Rule.Node>
): Scope.Variable | null {
    return node.type === 'Identifier' ? findVariable(sourceCode.getScope(node), node.name) : null;
}

function findUnchangedVariableValue(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<Rule.Node>,
    changesValue: MemberCheck
): Rule.Node | null {
    const changes = findChangingReferences(findIdentifiedVariable(sourceCode, node), changesValue);
    return changes.length > 0 ? null : findCurrentValue(sourceCode, node);
}

function findConstant(sourceCode: Readonly<SourceCode>, value: Readonly<Rule.Node>): Rule.Node | null {
    const variable = findIdentifiedVariable(sourceCode, value);
    return variable === null || isNeverReassigned(variable) ? value : null;
}

function getValueProperties(
    sourceCode: Readonly<SourceCode>,
    container: Readonly<Rule.Node>
): readonly (ClassMember | Property)[] {
    return container.type === 'ObjectExpression'
        ? container.properties.filter(function (property) {
            return property.type === 'Property';
        })
        : findAccessibleFields(sourceCode, container).toReversed();
}

function readProperty(
    sourceCode: Readonly<SourceCode>,
    container: Readonly<Rule.Node>,
    propertyName: string | undefined
): Rule.Node | null {
    const property = getValueProperties(sourceCode, container).findLast(function (candidate) {
        return getStaticPropertyName(sourceCode, candidate) === propertyName;
    });
    return property === undefined ? null : findConstant(sourceCode, asRuleNode(property.value));
}

function readUnchangedProperty(
    sourceCode: Readonly<SourceCode>,
    object: Readonly<Rule.Node> | null,
    propertyName: string | undefined
): Rule.Node | null {
    const container = object?.type === 'Identifier'
        ? findUnchangedVariableValue(sourceCode, object, writesProperty(sourceCode, propertyName))
        : object;
    return container === null ? null : readProperty(sourceCode, container, propertyName);
}

function findAssignedValue(
    sourceCode: Readonly<SourceCode>,
    member: Readonly<MemberExpression>,
    storedObject: Readonly<Rule.Node> | null
): Rule.Node | null {
    const changesProperty = writesProperty(sourceCode, getStaticPropertyName(sourceCode, member));
    const readObject = resolveThisObject(sourceCode, asRuleNode(member.object));
    const object = readObject.type === 'Identifier' ? readObject : storedObject;
    const property = object?.type === 'Identifier'
        ? findSettledProperties(sourceCode, object, member, changesProperty)?.at(-1)
        : undefined;
    return property === undefined ? null : findConstant(sourceCode, property.value);
}

function findValue(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<Rule.Node>,
    changesValue: MemberCheck
): Rule.Node | null {
    const value = resolveThisObject(sourceCode, node);
    if (value.type === 'Identifier') {
        return findUnchangedVariableValue(sourceCode, value, changesValue);
    }
    if (value.type !== 'MemberExpression') {
        return value;
    }
    const propertyName = getStaticPropertyName(sourceCode, value);
    const object = findValue(sourceCode, asRuleNode(value.object), writesProperty(sourceCode, propertyName));
    return findAssignedValue(sourceCode, value, object) ??
        readUnchangedProperty(sourceCode, object, propertyName);
}

export function findUnchangedValue(sourceCode: Readonly<SourceCode>, node: Readonly<Rule.Node>): Rule.Node | null {
    return findValue(sourceCode, node, isWritten);
}

export function findPropertyValuesAfterChanges(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<Rule.Node>
): readonly Rule.Node[] {
    const assignedProperties = node.type === 'Identifier'
        ? findSettledProperties(sourceCode, node, node, isWritten)
        : null;
    const definedProperties = assignedProperties === null
        ? []
        : getValueProperties(sourceCode, findCurrentValue(sourceCode, node) ?? node);
    const valuesByName = new Map<unknown, Rule.Node>();
    definedProperties.forEach(function (property) {
        valuesByName.set(getStaticPropertyName(sourceCode, property) ?? property, asRuleNode(property.value));
    });
    assignedProperties?.forEach(function ({ name, value }) {
        valuesByName.set(name, value);
    });
    return Array.from(valuesByName.values());
}
