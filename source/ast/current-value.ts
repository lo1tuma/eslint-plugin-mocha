import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, Scope, SourceCode } from 'eslint';
import { getLastOrThrow } from '../list.ts';
import { findConstantValue, getDefinedValue } from './constant-value.ts';
import { expectNodeRange } from './node-location.ts';
import { getParentNode } from './node-types.ts';
import { asRuleNode, isRuleNode } from './rule-node.ts';

export function isInDeclaringBlock(variable: Readonly<Scope.Variable>, assignment: Rule.Node): boolean {
    const declaration = variable.defs.at(-1)?.parent;
    return isRuleNode(declaration) &&
        Object.is(declaration.parent, getParentNode(getParentNode(assignment)));
}

function findAssignedValue(variable: Readonly<Scope.Variable>, target: Rule.Node): Rule.Node | null {
    const assignment = getParentNode(target);
    if (assignment.type !== 'AssignmentExpression') {
        return null;
    }
    const value = asRuleNode(assignment.right);
    return assignment.operator === '=' && isInDeclaringBlock(variable, assignment) ? value : null;
}

function findWrittenValue(
    variable: Readonly<Scope.Variable>,
    reference: Readonly<Scope.Reference>
): Rule.Node | null {
    return reference.init === true
        ? getDefinedValue(getLastOrThrow(variable.defs))
        : findAssignedValue(variable, asRuleNode(reference.identifier));
}

function findWrittenValues(variable: Readonly<Scope.Variable>): readonly Rule.Node[] {
    const values = variable
        .references
        .filter(function (reference) {
            return reference.isWrite();
        })
        .map(function (reference) {
            return findWrittenValue(variable, reference);
        });
    const knownValues = values.filter(function isKnownValue(value) {
        return value !== null;
    });
    return knownValues.length === values.length ? knownValues : [];
}

function isUsedInNestedFunction(variable: Readonly<Scope.Variable>): boolean {
    return variable.references.some(function (reference) {
        return reference.from.variableScope !== variable.scope.variableScope;
    });
}

function findReassignedValue(variable: Readonly<Scope.Variable>, node: Readonly<Rule.Node>): Rule.Node | null {
    const values = findWrittenValues(variable);
    if (isUsedInNestedFunction(variable)) {
        return values.length === 1 ? getLastOrThrow(values) : null;
    }
    const [ , nodeEnd ] = expectNodeRange(node);
    return values.findLast(function (value) {
        const [ , valueEnd ] = expectNodeRange(value);
        return valueEnd < nodeEnd;
    }) ?? null;
}

export function findCurrentValue(sourceCode: Readonly<SourceCode>, node: Readonly<Rule.Node>): Rule.Node | null {
    const variable = node.type === 'Identifier' ? findVariable(sourceCode.getScope(node), node.name) : null;
    return variable === null ? null : findConstantValue(variable) ?? findReassignedValue(variable, node);
}
