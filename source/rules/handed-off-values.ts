import type { Rule, SourceCode } from 'eslint';
import { getContainedValues } from '../ast/contained-values.ts';
import { getParentNode, isFunction } from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { findBoundFunction, findInvokedFunction } from '../tracked-callback-reference-state.ts';
import { findAssignedPropertyValues, findPropertyValue, findVariableValue } from './local-object-values.ts';

type CallExpression = Readonly<Parameters<Exclude<Rule.RuleListener['CallExpression'], undefined>>[0]>;
type NewExpression = Readonly<Parameters<Exclude<Rule.RuleListener['NewExpression'], undefined>>[0]>;
type AssignmentExpression = Extract<Rule.Node, { readonly type: 'AssignmentExpression'; }>;

const containerTypes: ReadonlySet<string | undefined> = new Set([
    'ArrayExpression',
    'ObjectExpression',
    'SpreadElement'
]);
const callTypes: ReadonlySet<string | undefined> = new Set([ 'CallExpression', 'NewExpression' ]);

function findContainedValues(sourceCode: Readonly<SourceCode>, node: Rule.Node): readonly (Rule.Node | null)[] {
    if (node.type === 'Identifier') {
        return [ findVariableValue(sourceCode, node), ...findAssignedPropertyValues(sourceCode, node) ];
    }
    if (node.type === 'MemberExpression') {
        return [ findPropertyValue(sourceCode, node) ];
    }
    return [ ...getContainedValues(node).map(asRuleNode), findBoundFunction(sourceCode, node) ];
}

function addContainedValues(
    sourceCode: Readonly<SourceCode>,
    values: readonly Rule.Node[]
): readonly Rule.Node[] {
    const containedValues = values
        .flatMap(function (value) {
            return findContainedValues(sourceCode, value);
        })
        .filter(function isKnownValue(value) {
            return value !== null;
        });
    const knownValues = Array.from(new Set([ ...values, ...containedValues ]));
    return knownValues.length === values.length ? values : addContainedValues(sourceCode, knownValues);
}

export function findHandedOffValues(sourceCode: Readonly<SourceCode>, value: Rule.Node): readonly Rule.Node[] {
    return addContainedValues(sourceCode, [ value ]);
}

export function findCalledOrPassedValues(
    sourceCode: Readonly<SourceCode>,
    node: CallExpression
): readonly Rule.Node[] {
    const callee = asRuleNode(node.callee);
    const calledFunction = findInvokedFunction(sourceCode, callee) ?? callee;
    return addContainedValues(sourceCode, [ calledFunction, ...node.arguments.map(asRuleNode) ]);
}

export function getConstructorArguments(node: NewExpression): readonly Rule.Node[] {
    return node.arguments.map(asRuleNode);
}

function isLocalContainer(sourceCode: Readonly<SourceCode>, node: Rule.Node): boolean {
    if (node.type === 'MemberExpression') {
        return isLocalContainer(sourceCode, asRuleNode(node.object));
    }
    const value = node.type === 'Identifier' ? findVariableValue(sourceCode, node) : null;
    return value?.type === 'ObjectExpression' || value?.type === 'ArrayExpression';
}

function assignsToOtherObject(sourceCode: Readonly<SourceCode>, node: Readonly<AssignmentExpression>): boolean {
    return node.operator === '=' && node.left.type === 'MemberExpression' &&
        !isLocalContainer(sourceCode, asRuleNode(node.left.object));
}

function isPartOfParentValue(node: Rule.Node): boolean {
    const { parent } = node;
    if (parent?.type === 'ConditionalExpression') {
        return !Object.is(parent.test, node);
    }
    return parent?.type === 'Property' ? Object.is(parent.value, node) : containerTypes.has(parent?.type);
}

function findOutermostValue(node: Rule.Node): Rule.Node {
    return isPartOfParentValue(node) ? findOutermostValue(getParentNode(node)) : node;
}

export function isHandedOffInPlace(sourceCode: Readonly<SourceCode>, node: Rule.Node): boolean {
    const { parent } = findOutermostValue(node);
    if (parent?.type === 'AssignmentExpression') {
        return assignsToOtherObject(sourceCode, parent);
    }
    return callTypes.has(parent?.type);
}

export function createValueHandoffVisitors(
    sourceCode: Readonly<SourceCode>,
    recordValueHandoff: (value: Rule.Node) => void
): Readonly<Rule.RuleListener> {
    function recordEvaluatedValue(node: Rule.Node): void {
        if (!isFunction(node) && isHandedOffInPlace(sourceCode, node)) {
            recordValueHandoff(node);
        }
    }

    return {
        'ConditionalExpression > *.consequent:exit': recordEvaluatedValue,
        'ConditionalExpression > *.alternate:exit': recordEvaluatedValue,
        'AssignmentExpression > *.right:exit': recordEvaluatedValue
    };
}
