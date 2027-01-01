import type { Rule, Scope } from 'eslint';
import { getLastOrThrow } from '../list.ts';
import { asRuleNode } from './rule-node.ts';

export function isNeverReassigned(variable: Readonly<Scope.Variable>): boolean {
    return variable.defs.length === 1 && variable.references.every(function (reference) {
        return reference.init === true || !reference.isWrite();
    });
}

export function getDefinedValue(definition: Readonly<Scope.Definition>): Rule.Node | null {
    if (definition.type === 'FunctionName') {
        return asRuleNode(definition.node);
    }
    if (definition.type !== 'Variable' || definition.node.id.type !== 'Identifier') {
        return null;
    }
    const value = definition.node.init ?? null;
    return value === null ? null : asRuleNode(value);
}

export function findConstantValue(variable: Readonly<Scope.Variable>): Rule.Node | null {
    return isNeverReassigned(variable) ? getDefinedValue(getLastOrThrow(variable.defs)) : null;
}
