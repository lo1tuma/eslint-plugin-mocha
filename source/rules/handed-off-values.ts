import type { Rule, SourceCode } from 'eslint';
import { getContainedValues } from '../ast/contained-values.ts';
import { findCurrentValue } from '../ast/current-value.ts';
import { getParentNode, isFunction } from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { findBoundFunction, findInvokedFunction, type TrackedBinding } from '../tracked-callback-reference-state.ts';
import { findMemberValues, findValuesOfThis, hasUnknownParentClass } from '../ast/class-members.ts';
import { resolveThisObject } from '../ast/this-object.ts';
import { findAssignedPropertyValues, findConstructors, findPropertyValues } from './local-object-values.ts';
import { isReadableOuterVariable } from './outer-variable.ts';

type CallExpression = Readonly<Parameters<Exclude<Rule.RuleListener['CallExpression'], undefined>>[0]>;
type MemberExpression = Extract<Rule.Node, { readonly type: 'MemberExpression'; }>;
type NewExpression = Extract<Rule.Node, { readonly type: 'NewExpression'; }>;

const containerTypes: ReadonlySet<string> = new Set([
    'ArrayExpression',
    'ObjectExpression',
    'SpreadElement'
]);
const callTypes: ReadonlySet<string> = new Set([ 'CallExpression', 'NewExpression' ]);

function findCalledMethods(sourceCode: Readonly<SourceCode>, node: MemberExpression): readonly Rule.Node[] {
    const methods = findPropertyValues(sourceCode, node);
    const object = asRuleNode(node.object);
    const instance = findCurrentValue(sourceCode, object) ?? object;
    if (methods.length > 0 || !hasUnknownParentClass(sourceCode, instance)) {
        return methods;
    }
    return instance.type === 'Super' ? findValuesOfThis(sourceCode, instance) : [ instance ];
}

function findContainedValues(sourceCode: Readonly<SourceCode>, value: Rule.Node): readonly (Rule.Node | null)[] {
    const node = resolveThisObject(sourceCode, value);
    if (node.type === 'Identifier') {
        return [ findCurrentValue(sourceCode, node), ...findAssignedPropertyValues(sourceCode, node) ];
    }
    if (node.type === 'MemberExpression') {
        return findCalledMethods(sourceCode, node);
    }
    return [
        ...getContainedValues(node).map(asRuleNode),
        ...findMemberValues(sourceCode, node),
        findBoundFunction(sourceCode, node)
    ];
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
    const calledFunctions = callee.type === 'Super'
        ? findConstructors(sourceCode, callee)
        : [ findInvokedFunction(sourceCode, callee) ?? callee ];
    return addContainedValues(sourceCode, [ ...calledFunctions, ...node.arguments.map(asRuleNode) ]);
}

export function findConstructionValues(
    sourceCode: Readonly<SourceCode>,
    node: NewExpression
): readonly Rule.Node[] {
    return [ ...findConstructors(sourceCode, node), ...node.arguments.map(asRuleNode) ];
}

function isLocalContainer(sourceCode: Readonly<SourceCode>, node: Rule.Node): boolean {
    if (node.type === 'MemberExpression') {
        return isLocalContainer(sourceCode, asRuleNode(node.object));
    }
    const value = findCurrentValue(sourceCode, node);
    return value?.type === 'ObjectExpression' || value?.type === 'ArrayExpression';
}

function isReadableOutsideOfTest(
    sourceCode: Readonly<SourceCode>,
    target: Rule.Node,
    callbackBinding: TrackedBinding
): boolean {
    if (target.type === 'Identifier') {
        return isReadableOuterVariable(sourceCode, target, callbackBinding);
    }
    return target.type === 'MemberExpression' && !isLocalContainer(sourceCode, asRuleNode(target.object));
}

function isPartOfParentValue(node: Rule.Node): boolean {
    const parent = getParentNode(node);
    if (parent.type === 'ConditionalExpression') {
        return !Object.is(parent.test, node);
    }
    return parent.type === 'Property' ? Object.is(parent.value, node) : containerTypes.has(parent.type);
}

function findOutermostValue(node: Rule.Node): Rule.Node {
    return isPartOfParentValue(node) ? findOutermostValue(getParentNode(node)) : node;
}

export function isHandedOffInPlace(
    sourceCode: Readonly<SourceCode>,
    node: Rule.Node,
    callbackBinding: TrackedBinding
): boolean {
    const parent = getParentNode(findOutermostValue(node));
    if (parent.type === 'AssignmentExpression') {
        return parent.operator === '=' &&
            isReadableOutsideOfTest(sourceCode, asRuleNode(parent.left), callbackBinding);
    }
    return callTypes.has(parent.type);
}

export function createValueHandoffVisitors(
    recordValueInPlace: (value: Rule.Node) => void
): Readonly<Rule.RuleListener> {
    function recordEvaluatedValue(node: Rule.Node): void {
        if (!isFunction(node)) {
            recordValueInPlace(node);
        }
    }

    return {
        'ConditionalExpression > *.consequent:exit': recordEvaluatedValue,
        'ConditionalExpression > *.alternate:exit': recordEvaluatedValue,
        'AssignmentExpression > *.right:exit': recordEvaluatedValue
    };
}
