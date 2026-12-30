import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, SourceCode } from 'eslint';
import { findConstantValue } from '../ast/constant-value.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import type { CallbackHandlingContext, CallbackHandlingOperation } from '../callback-handling-state.ts';
import { hasUnhandledReturnPath } from '../done-callback-paths.ts';

type CallExpression = Readonly<Parameters<Exclude<Rule.RuleListener['CallExpression'], undefined>>[0]>;
type CallbackPaths = Pick<CallbackHandlingContext, 'callbackBinding' | 'codePath' | 'operationsBySegmentId'>;
type NestedFunction = CallbackPaths & { readonly functionNode: Rule.Node; };

export type CallbackHandoffs = {
    readonly recordCall: (node: CallExpression) => void;
    readonly recordFunction: (nestedFunction: Readonly<NestedFunction>) => void;
    readonly findCompletedOperations: (paths: Readonly<CallbackPaths>) => CallbackPaths['operationsBySegmentId'];
};

function resolveConstantValue(sourceCode: Readonly<SourceCode>, node: Rule.Node): Rule.Node {
    const variable = node.type === 'Identifier' ? findVariable(sourceCode.getScope(node), node.name) : null;
    return variable === null ? node : findConstantValue(variable) ?? node;
}

function getPossibleCallbacks(argument: Rule.Node): readonly Rule.Node[] {
    if (argument.type === 'SpreadElement') {
        return getPossibleCallbacks(asRuleNode(argument.argument));
    }
    if (argument.type !== 'ObjectExpression') {
        return [ argument ];
    }
    return argument.properties.map(function (property) {
        return asRuleNode(property.type === 'Property' ? property.value : property.argument);
    });
}

function findCalledOrPassedValues(sourceCode: Readonly<SourceCode>, node: CallExpression): readonly Rule.Node[] {
    return [ node.callee, ...node.arguments ]
        .map(asRuleNode)
        .flatMap(getPossibleCallbacks)
        .map(function (candidate) {
            return resolveConstantValue(sourceCode, candidate);
        });
}

export function createCallbackHandoffs(sourceCode: Readonly<SourceCode>): CallbackHandoffs {
    const valuesByCall = new WeakMap<Rule.Node, readonly Rule.Node[]>();
    const nestedFunctions = new WeakMap<Rule.Node, Readonly<NestedFunction>>();
    const completingFunctions = new WeakMap<Rule.Node, boolean>();

    function assumeRecursiveCallsComplete(functionNode: Rule.Node): void {
        completingFunctions.set(functionNode, true);
    }

    function findCompletedOperations(paths: Readonly<CallbackPaths>): CallbackPaths['operationsBySegmentId'] {
        function determineCompletion(functionNode: Rule.Node, nestedFunction: Readonly<NestedFunction>): boolean {
            assumeRecursiveCallsComplete(functionNode);
            const operationsBySegmentId = findCompletedOperations(nestedFunction);
            const completes = !hasUnhandledReturnPath({ ...nestedFunction, operationsBySegmentId, sourceCode });
            completingFunctions.set(functionNode, completes);
            return completes;
        }

        function alwaysCompletes(functionNode: Rule.Node): boolean {
            const nestedFunction = nestedFunctions.get(functionNode);
            if (nestedFunction?.callbackBinding !== paths.callbackBinding) {
                return false;
            }
            return completingFunctions.get(functionNode) ?? determineCompletion(functionNode, nestedFunction);
        }

        function isCompleted(operation: Readonly<CallbackHandlingOperation>): boolean {
            const values = operation.type === 'callbackHandoff' ? valuesByCall.get(operation.node) : undefined;
            return values === undefined || values.some(alwaysCompletes);
        }

        return new Map(
            Array.from(paths.operationsBySegmentId, function ([ segmentId, operations ]) {
                return [ segmentId, operations.filter(isCompleted) ] as const;
            })
        );
    }

    return {
        recordCall(node) {
            valuesByCall.set(node, findCalledOrPassedValues(sourceCode, node));
        },
        recordFunction(nestedFunction) {
            nestedFunctions.set(nestedFunction.functionNode, nestedFunction);
        },
        findCompletedOperations
    };
}
