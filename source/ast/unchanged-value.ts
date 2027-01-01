import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, Scope, SourceCode } from 'eslint';
import { findAccessibleFields } from './class-members.ts';
import { isNeverReassigned } from './constant-value.ts';
import { findCurrentValue } from './current-value.ts';
import { getParentNode } from './node-types.ts';
import { asRuleNode } from './rule-node.ts';
import { getStaticPropertyName } from './static-property-name.ts';
import { resolveThisObject } from './this-object.ts';

type MemberExpression = Extract<Rule.Node, { readonly type: 'MemberExpression'; }>;
type MemberCheck = (member: Readonly<MemberExpression>) => boolean;

const storingTypes: ReadonlySet<string> = new Set([ 'AssignmentExpression', 'VariableDeclarator' ]);

function isWritten(member: Readonly<Rule.Node>): boolean {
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
    const references = findIdentifiedVariable(sourceCode, node)?.references ?? [];
    const isChanged = references.some(function (reference) {
        const parent = getParentNode(asRuleNode(reference.identifier));
        return parent.type === 'MemberExpression'
            ? changesValue(parent)
            : storingTypes.has(parent.type) && reference.isRead();
    });
    return isChanged ? null : findCurrentValue(sourceCode, node);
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
    const value = property === undefined ? null : asRuleNode(property.value);
    const variable = value === null ? null : findIdentifiedVariable(sourceCode, value);
    return variable === null || isNeverReassigned(variable) ? value : null;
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

    function changesProperty(member: Readonly<MemberExpression>): boolean {
        return isWritten(member) && [ propertyName, undefined ].includes(getStaticPropertyName(sourceCode, member));
    }

    const object = findValue(sourceCode, asRuleNode(value.object), changesProperty);
    const container = object?.type === 'Identifier'
        ? findUnchangedVariableValue(sourceCode, object, changesProperty)
        : object;
    return container === null ? null : readProperty(sourceCode, container, propertyName);
}

export function findUnchangedValue(sourceCode: Readonly<SourceCode>, node: Readonly<Rule.Node>): Rule.Node | null {
    return findValue(sourceCode, node, isWritten);
}
