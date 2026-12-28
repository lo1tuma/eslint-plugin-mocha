import { getStaticValue } from '@eslint-community/eslint-utils';
import type { SourceCode } from 'eslint';
import {
    type CallExpression,
    isCallExpression,
    isFunction,
    isIdentifier,
    isLiteral,
    isMemberExpression,
    type MemberExpression
} from '../ast/node-types.ts';
import { type TraversableNode, visitChildNodes } from '../ast/visit-child-nodes.ts';
import { configCallNames, type MochaConfigCall } from './descriptors.ts';

const maximumTimeout = Number.parseInt('2147483647', 10);

function isFiniteNumber(value: unknown): value is number {
    return Number.isFinite(value);
}

function getMemberName(member: Readonly<MemberExpression>): string | null {
    if (isLiteral(member.property)) {
        return String(member.property.value);
    }

    return !member.computed && isIdentifier(member.property) ? member.property.name : null;
}

function getContextConfigName(callee: Readonly<CallExpression['callee']>): MochaConfigCall | undefined {
    if (!isMemberExpression(callee) || callee.object.type !== 'ThisExpression') {
        return undefined;
    }

    const memberName = getMemberName(callee);
    return configCallNames.find(function (configName) {
        return configName === memberName;
    });
}

export function isSuiteConfigCall(node: Readonly<TraversableNode>): boolean {
    return isCallExpression(node) && getContextConfigName(node.callee) !== undefined;
}

export function getStaticNumericConfigValue(
    node: Readonly<CallExpression>,
    sourceCode: Readonly<SourceCode>
): number | null {
    const [ firstArgument ] = node.arguments;

    if (firstArgument === undefined) {
        return null;
    }

    const staticValue = getStaticValue(firstArgument, sourceCode.getScope(firstArgument));
    const value = staticValue?.value;

    return isFiniteNumber(value)
        ? value
        : null;
}

export function isDisabledTimeoutValue(value: number): boolean {
    return value <= 0 || value >= maximumTimeout;
}

export function visitMochaContextConfigCalls(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<TraversableNode>,
    configName: MochaConfigCall,
    visitor: (callExpression: Readonly<CallExpression>) => void
): void {
    if (isCallExpression(node) && getContextConfigName(node.callee) === configName) {
        visitor(node);
    }

    if (isFunction(node) && node.type !== 'ArrowFunctionExpression') {
        return;
    }

    visitChildNodes(sourceCode, node, function (childNode) {
        visitMochaContextConfigCalls(sourceCode, childNode, configName, visitor);
    });
}
