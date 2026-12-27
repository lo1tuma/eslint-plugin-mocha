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

type ContextConfigCall = {
    readonly name: MochaConfigCall;
    readonly node: Readonly<CallExpression>;
};

const callsBySource = new WeakMap<SourceCode, WeakMap<TraversableNode, readonly ContextConfigCall[]>>();

function collectContextConfigCalls(
    sourceCode: Readonly<SourceCode>,
    callbackBody: Readonly<TraversableNode>
): readonly ContextConfigCall[] {
    const calls: ContextConfigCall[] = [];

    function visit(node: Readonly<TraversableNode>): void {
        if (isCallExpression(node)) {
            const name = getContextConfigName(node.callee);
            if (name !== undefined) {
                calls.push({ name, node });
            }
        }

        if (!isFunction(node) || node.type === 'ArrowFunctionExpression') {
            visitChildNodes(sourceCode, node, visit);
        }
    }

    visit(callbackBody);
    return calls;
}

function findContextConfigCalls(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<TraversableNode>
): readonly ContextConfigCall[] {
    const callsByNode = callsBySource.get(sourceCode) ?? new WeakMap<TraversableNode, readonly ContextConfigCall[]>();
    const cached = callsByNode.get(node);
    if (cached !== undefined) {
        return cached;
    }

    const calls = collectContextConfigCalls(sourceCode, node);
    callsByNode.set(node, calls);
    callsBySource.set(sourceCode, callsByNode);
    return calls;
}

export function visitMochaContextConfigCalls(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<TraversableNode>,
    configName: MochaConfigCall,
    visitor: (callExpression: Readonly<CallExpression>) => void
): void {
    for (const call of findContextConfigCalls(sourceCode, node)) {
        if (call.name === configName) {
            visitor(call.node);
        }
    }
}
