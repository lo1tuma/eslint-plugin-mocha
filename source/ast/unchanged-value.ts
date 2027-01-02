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
import { findAccessibleFields } from './class-members.ts';
import { isNeverReassigned } from './constant-value.ts';
import { findCurrentValue } from './current-value.ts';
import { asRuleNode } from './rule-node.ts';
import { getStaticPropertyName } from './static-property-name.ts';
import { resolveThisObject } from './this-object.ts';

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

function readProperty(
    sourceCode: Readonly<SourceCode>,
    container: Readonly<Rule.Node>,
    propertyName: string | undefined
): Rule.Node | null {
    const properties = container.type === 'ObjectExpression'
        ? container.properties.filter(function (property) {
            return property.type === 'Property';
        })
        : findAccessibleFields(sourceCode, container).toReversed();
    const property = properties.findLast(function (candidate) {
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
    changesProperty: MemberCheck
): Rule.Node | null {
    const object = asRuleNode(member.object);
    const property = object.type === 'Identifier'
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
    const changesProperty = writesProperty(sourceCode, propertyName);
    const object = findValue(sourceCode, asRuleNode(value.object), changesProperty);
    return findAssignedValue(sourceCode, value, changesProperty) ??
        readUnchangedProperty(sourceCode, object, propertyName);
}

export function findUnchangedValue(sourceCode: Readonly<SourceCode>, node: Readonly<Rule.Node>): Rule.Node | null {
    return findValue(sourceCode, node, isWritten);
}

export function findAddedValues(sourceCode: Readonly<SourceCode>, node: Readonly<Rule.Node>): readonly Rule.Node[] {
    const properties = node.type === 'Identifier'
        ? findSettledProperties(sourceCode, node, node, isWritten) ?? []
        : [];
    const valuesByName = new Map(properties.map(function ({ name, value }) {
        return [ name, value ];
    }));
    return Array.from(valuesByName.values());
}
