import type { Rule } from 'eslint';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import { type AnyFunction, isFunction } from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import type { CallbackHandlingOperation } from '../callback-handling-state.ts';
import { hasUnhandledReturnPath } from '../done-callback-paths.ts';
import { reduceWithArgs } from '../list.ts';
import { getIdentifierCallbackParameter } from '../mocha/callback-parameter.ts';
import {
    getMemberExpressionBindingAndProperty,
    getTrackedBinding,
    type TrackedBinding
} from '../tracked-callback-reference-state.ts';
import {
    type CompletionPath,
    createTryCompletionRecorder,
    type TryCompletionRecorder
} from '../try-completion-paths.ts';

type TrackedCallbackFunctionBase = {
    readonly callbackBinding: TrackedBinding;
    readonly functionNode: Readonly<AnyFunction>;
    readonly codePath: CompletionPath;
    readonly tryCompletions: TryCompletionRecorder;
    readonly currentSegments: ReadonlySet<Rule.CodePathSegment>;
    readonly operationsBySegmentId: ReadonlyMap<string, readonly CallbackHandlingOperation[]>;
};
export type DirectTrackedCallbackFunction = TrackedCallbackFunctionBase & {
    readonly callbackName: string;
    readonly callbackNode: Rule.Node;
};
type InheritedTrackedCallbackFunction = TrackedCallbackFunctionBase & {
    readonly callbackName: undefined;
    readonly callbackNode: undefined;
};
export type TrackedCallbackFunction = DirectTrackedCallbackFunction | InheritedTrackedCallbackFunction;

type CallbackTrackingOptions = {
    readonly ignorePending: boolean;
    readonly onTrackedFunctionEnd: (trackedFunction: Readonly<TrackedCallbackFunction>) => void;
    readonly trackHandledCallbackArguments: boolean;
};
type TrackedCallbackFunctionContext = {
    readonly codePath: Readonly<Rule.CodePath>;
    readonly inheritedCallbackBinding: TrackedBinding | undefined;
    readonly node: Readonly<Rule.Node>;
    readonly sourceCode: Readonly<Rule.RuleContext['sourceCode']>;
    readonly trackedCallbackNodes: Readonly<WeakSet<Rule.Node>>;
};

function pushSegmentOperation(
    operationsBySegmentId: ReadonlyMap<string, readonly CallbackHandlingOperation[]>,
    segment: Readonly<Rule.CodePathSegment>,
    operation: Readonly<CallbackHandlingOperation>
): ReadonlyMap<string, readonly CallbackHandlingOperation[]> {
    const operations = operationsBySegmentId.get(segment.id);

    if (operations === undefined) {
        return new Map([
            ...operationsBySegmentId,
            [ segment.id, [ operation ] ]
        ]);
    }

    return new Map([
        ...operationsBySegmentId,
        [ segment.id, [ ...operations, operation ] ]
    ]);
}

function createTrackedCallbackFunction(
    trackedCallbackFunctionContext: Readonly<TrackedCallbackFunctionContext>
): TrackedCallbackFunction | undefined {
    const {
        sourceCode,
        trackedCallbackNodes,
        inheritedCallbackBinding,
        codePath,
        node
    } = trackedCallbackFunctionContext;

    if (!isFunction(node)) {
        return undefined;
    }

    const callbackParameter = trackedCallbackNodes.has(node) ? getIdentifierCallbackParameter(node) : undefined;

    if (callbackParameter !== undefined) {
        return {
            callbackBinding: getTrackedBinding(sourceCode, callbackParameter),
            functionNode: node,
            callbackName: callbackParameter.name,
            callbackNode: asRuleNode(callbackParameter),
            codePath,
            tryCompletions: createTryCompletionRecorder(),
            currentSegments: new Set(),
            operationsBySegmentId: new Map()
        };
    }

    if (inheritedCallbackBinding === undefined) {
        return undefined;
    }

    return {
        callbackBinding: inheritedCallbackBinding,
        functionNode: node,
        callbackName: undefined,
        callbackNode: undefined,
        codePath,
        tryCompletions: createTryCompletionRecorder(),
        currentSegments: new Set(),
        operationsBySegmentId: new Map()
    };
}

function recordMemberPropertyAssignment(
    context: Readonly<Rule.RuleContext>,
    recordOperation: (operation: Readonly<CallbackHandlingOperation>) => void,
    node: Readonly<Rule.Node>,
    memberExpression: Parameters<typeof getMemberExpressionBindingAndProperty>[1]
): void {
    const bindingAndProperty = getMemberExpressionBindingAndProperty(context.sourceCode, memberExpression);

    if (bindingAndProperty === undefined) {
        return;
    }

    recordOperation({
        node,
        propertyName: bindingAndProperty.propertyName,
        source: null,
        target: bindingAndProperty.binding,
        type: 'containerPropertyAssignment'
    });
}

function recordThrowPoint(trackedFunction: Readonly<TrackedCallbackFunction> | undefined, node: Rule.Node): void {
    if (trackedFunction === undefined) {
        return;
    }

    const { currentSegments, operationsBySegmentId, tryCompletions } = trackedFunction;
    Array.from(currentSegments).forEach(function (segment, parallelPath) {
        const precedingOperations = operationsBySegmentId.get(segment.id)?.length ?? 0;
        tryCompletions.recordThrowPoint(segment, { node, parallelPath, precedingOperations });
    });
}

export function isDirectTrackedCallbackFunction(
    trackedFunction: Readonly<TrackedCallbackFunction>
): trackedFunction is Readonly<DirectTrackedCallbackFunction> {
    return trackedFunction.callbackName !== undefined;
}

function isHandledCallbackObjectArgument(
    node: Readonly<Rule.Node>,
    handledCallbackNodes: Readonly<WeakSet<Rule.Node>>
): boolean {
    return node.type === 'ObjectExpression' && node.properties.some(function (property) {
        return property.type === 'Property' && handledCallbackNodes.has(asRuleNode(property.value));
    });
}

export function createTrackedCallbackVisitors(
    context: Readonly<Rule.RuleContext>,
    callbackTrackingOptions: Readonly<CallbackTrackingOptions>
): Readonly<Rule.RuleListener> {
    const trackedCallbackNodes = new WeakSet<Rule.Node>();
    const handledCallbackNodes = new WeakSet<Rule.Node>();
    const trackedFunctions = new Map<Rule.CodePath | null, TrackedCallbackFunction | undefined>();
    let currentCodePath: Rule.CodePath | null = null;

    function updateCurrentTrackedFunction(
        updateTrackedFunction: (trackedFunction: Readonly<TrackedCallbackFunction>) => TrackedCallbackFunction
    ): void {
        const trackedFunction = trackedFunctions.get(currentCodePath);

        if (trackedFunction !== undefined) {
            trackedFunctions.set(currentCodePath, updateTrackedFunction(trackedFunction));
        }
    }

    function recordOperation(operation: Readonly<CallbackHandlingOperation>): void {
        updateCurrentTrackedFunction(function (trackedFunction) {
            return {
                ...trackedFunction,
                operationsBySegmentId: reduceWithArgs(
                    Array.from(trackedFunction.currentSegments),
                    pushSegmentOperation,
                    trackedFunction.operationsBySegmentId,
                    operation
                )
            };
        });
    }

    function trackMochaCallback(node: Readonly<Rule.Node>): void {
        trackedCallbackNodes.add(node);
    }

    function trackHandledCallbackNode(trackedFunction: Readonly<TrackedCallbackFunction>): void {
        if (
            callbackTrackingOptions.trackHandledCallbackArguments &&
            !isDirectTrackedCallbackFunction(trackedFunction) &&
            !hasUnhandledReturnPath({
                callbackBinding: trackedFunction.callbackBinding,
                codePath: trackedFunction.codePath,
                operationsBySegmentId: trackedFunction.operationsBySegmentId,
                sourceCode: context.sourceCode
            })
        ) {
            handledCallbackNodes.add(trackedFunction.functionNode);
        }
    }

    function hasHandledCallbackArgument(
        node: Readonly<Parameters<Exclude<Rule.RuleListener['CallExpression'], undefined>>[0]>
    ): boolean {
        return node.arguments.some(function (argument) {
            const candidate = argument.type === 'SpreadElement' ? argument.argument : argument;

            if (handledCallbackNodes.has(asRuleNode(candidate))) {
                return true;
            }

            return isHandledCallbackObjectArgument(asRuleNode(candidate), handledCallbackNodes);
        });
    }

    return createMochaVisitors(context, {
        testCaseCallback(visitorContext) {
            if (visitorContext.modifier === 'pending' && callbackTrackingOptions.ignorePending) {
                return;
            }

            trackMochaCallback(visitorContext.node);
        },

        hookCallback(visitorContext) {
            trackMochaCallback(visitorContext.node);
        },

        onCodePathStart(codePath, node) {
            const trackedFunction = createTrackedCallbackFunction({
                sourceCode: context.sourceCode,
                trackedCallbackNodes,
                inheritedCallbackBinding: trackedFunctions.get(codePath.upper)?.callbackBinding,
                codePath,
                node
            });

            trackedFunctions.set(codePath, trackedFunction);
            currentCodePath = codePath;
        },

        onCodePathEnd(codePath) {
            const trackedFunction = trackedFunctions.get(codePath);
            currentCodePath = codePath.upper;

            if (trackedFunction !== undefined) {
                const completedFunction = {
                    ...trackedFunction,
                    ...trackedFunction.tryCompletions.separateCompletions(
                        codePath,
                        trackedFunction.operationsBySegmentId
                    )
                };
                trackHandledCallbackNode(completedFunction);
                callbackTrackingOptions.onTrackedFunctionEnd(completedFunction);
            }
        },

        onCodePathSegmentStart(segment, node) {
            trackedFunctions.get(currentCodePath)?.tryCompletions.recordStart(segment, node);
            updateCurrentTrackedFunction(function (trackedFunction) {
                return {
                    ...trackedFunction,
                    currentSegments: new Set([ ...trackedFunction.currentSegments, segment ])
                };
            });
        },

        onCodePathSegmentEnd(segment, node) {
            trackedFunctions.get(currentCodePath)?.tryCompletions.recordEnd(segment, node);
            updateCurrentTrackedFunction(function (trackedFunction) {
                return {
                    ...trackedFunction,
                    currentSegments: new Set(
                        Array.from(trackedFunction.currentSegments).filter(function (currentSegment) {
                            return currentSegment !== segment;
                        })
                    )
                };
            });
        },

        'ReturnStatement:exit'() {
            const trackedFunction = trackedFunctions.get(currentCodePath);
            trackedFunction?.currentSegments.forEach(trackedFunction.tryCompletions.recordReturn);
        },

        'MemberExpression:exit'(node) {
            recordThrowPoint(trackedFunctions.get(currentCodePath), node);
        },

        'NewExpression:exit'(node) {
            recordThrowPoint(trackedFunctions.get(currentCodePath), node);
        },

        'ImportExpression:exit'(node) {
            recordThrowPoint(trackedFunctions.get(currentCodePath), node);
        },

        'CallExpression:exit'(node) {
            recordThrowPoint(trackedFunctions.get(currentCodePath), node);

            if (hasHandledCallbackArgument(node)) {
                recordOperation({ node, type: 'callbackHandoff' });
            }

            recordOperation({ node, type: 'call' });
        },

        'VariableDeclarator:exit'(node) {
            if (node.id.type !== 'Identifier') {
                return;
            }

            recordOperation({
                node,
                source: node.init === null ? null : asRuleNode(node.init),
                target: getTrackedBinding(context.sourceCode, node.id),
                type: 'bindingAssignment'
            });
        },

        'AssignmentExpression:exit'(node) {
            if (node.left.type === 'Identifier') {
                recordOperation({
                    node,
                    source: asRuleNode(node.right),
                    target: getTrackedBinding(context.sourceCode, node.left),
                    type: 'bindingAssignment'
                });
                return;
            }

            if (node.left.type !== 'MemberExpression') {
                return;
            }

            const bindingAndProperty = getMemberExpressionBindingAndProperty(context.sourceCode, node.left);

            if (bindingAndProperty === undefined) {
                return;
            }

            recordOperation({
                node,
                propertyName: bindingAndProperty.propertyName,
                source: asRuleNode(node.right),
                target: bindingAndProperty.binding,
                type: 'containerPropertyAssignment'
            });
        },

        'UpdateExpression:exit'(node) {
            if (node.argument.type === 'Identifier') {
                recordOperation({
                    node,
                    source: null,
                    target: getTrackedBinding(context.sourceCode, node.argument),
                    type: 'bindingAssignment'
                });
                return;
            }

            if (node.argument.type !== 'MemberExpression') {
                return;
            }

            recordMemberPropertyAssignment(context, recordOperation, node, node.argument);
        },

        'UnaryExpression:exit'(node) {
            if (node.operator !== 'delete' || node.argument.type !== 'MemberExpression') {
                return;
            }

            recordMemberPropertyAssignment(context, recordOperation, node, node.argument);
        }
    });
}
