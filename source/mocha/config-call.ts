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

function getConfigName(callee: Readonly<MemberExpression>): MochaConfigCall | undefined {
    const memberName = getMemberName(callee);
    return configCallNames.find(function (configName) {
        return configName === memberName;
    });
}

function findChainStart(node: Readonly<TraversableNode>): Readonly<TraversableNode> {
    if (!isCallExpression(node) || node.arguments.length === 0 || !isMemberExpression(node.callee)) {
        return node;
    }

    return getConfigName(node.callee) === undefined ? node : findChainStart(node.callee.object);
}

function getContextConfigName(callee: Readonly<CallExpression['callee']>): MochaConfigCall | undefined {
    return isMemberExpression(callee) && findChainStart(callee.object).type === 'ThisExpression'
        ? getConfigName(callee)
        : undefined;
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
