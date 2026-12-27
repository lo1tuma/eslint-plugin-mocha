import type { Rule } from 'eslint';
import type { Except } from 'type-fest';
import { getAllCustomNameDetails, getCustomNameDetailsForInterface } from '../mocha/all-name-details.ts';
import type { MochaConfigCall, MochaEntityType, MochaInterface, MochaModifier } from '../mocha/descriptors.ts';
import { getAdditionalNames, getInterface } from '../settings.ts';
import { findMochaVariableCalls, type ResolvedReferenceWithNameDetails } from './find-mocha-variable-calls.ts';
import {
    type AnyFunctionExpressionNode,
    getFunctionExpressionLastArgument
} from './function-expression-arguments.ts';
import { cachePerSourceAndSettings } from './per-source-cache.ts';
import type { CallExpression } from './node-types.ts';

type MochaVisitor = (context: Readonly<VisitorContext>) => void;
type ExpressionListener<Name extends keyof Rule.RuleListener> = Exclude<Rule.RuleListener[Name], undefined>;
type CallExpressionNode = Readonly<Parameters<ExpressionListener<'CallExpression'>>[0]>;
type FunctionExpressionNode = Readonly<Parameters<ExpressionListener<'FunctionExpression'>>[0]>;
type MemberExpressionNode = Readonly<Parameters<ExpressionListener<'MemberExpression'>>[0]>;
type CallExpressionNodeVisitor = (node: CallExpressionNode) => void;
type FunctionExpressionNodeVisitor = (node: FunctionExpressionNode) => void;
type MemberExpressionNodeVisitor = (node: MemberExpressionNode) => void;
type MochaCallbackVisitor = (context: Readonly<CallbackVisitorContext>) => void;
type TestEntityVisitors = {
    readonly config?: MochaVisitor | undefined;
    readonly 'config:exit'?: MochaVisitor | undefined;
    readonly testCase?: MochaVisitor | undefined;
    readonly 'testCase:exit'?: MochaVisitor | undefined;
    readonly testCaseCallback?: MochaCallbackVisitor | undefined;
    readonly 'testCaseCallback:exit'?: MochaCallbackVisitor | undefined;
    readonly suite?: MochaVisitor | undefined;
    readonly 'suite:exit'?: MochaVisitor | undefined;
    readonly suiteCallback?: MochaCallbackVisitor | undefined;
    readonly 'suiteCallback:exit'?: MochaCallbackVisitor | undefined;
    readonly hook?: MochaVisitor | undefined;
    readonly 'hook:exit'?: MochaVisitor | undefined;
    readonly hookCallback?: MochaCallbackVisitor | undefined;
    readonly 'hookCallback:exit'?: MochaCallbackVisitor | undefined;
    readonly suiteOrTestCase?: MochaVisitor | undefined;
    readonly 'suiteOrTestCase:exit'?: MochaVisitor | undefined;
    readonly anyTestEntity?: MochaVisitor | undefined;
    readonly 'anyTestEntity:exit'?: MochaVisitor | undefined;
    readonly anyTestEntityCallback?: MochaCallbackVisitor | undefined;
    readonly 'anyTestEntityCallback:exit'?: MochaCallbackVisitor | undefined;
};

type MochaSpecificVisitors = TestEntityVisitors & {
    readonly nonMochaCallExpression?: Rule.RuleListener['CallExpression'];
    readonly nonMochaMemberExpression?: Rule.RuleListener['MemberExpression'];
    readonly mochaFunctionExpression?: Rule.RuleListener['FunctionExpression'];
};

type ExplicitKey<K> = string extends K ? never : number extends K ? never : symbol extends K ? never : K;

type RemoveIndex<T> = {
    [K in keyof T as ExplicitKey<K>]: T[K];
};

type MochaVisitors = Readonly<
    MochaSpecificVisitors &
    Record<`${string},${string}`, (node: Readonly<Rule.Node>) => void> &
    RemoveIndex<Rule.RuleListener>
>;

export type VisitorContext = {
    readonly name: string;
    readonly node: Rule.Node;
    readonly type: MochaEntityType;
    readonly config: MochaConfigCall | null;
    readonly modifier: MochaModifier | null;
    readonly interface: MochaInterface;
};
type CallbackVisitorContext = Except<VisitorContext, 'node'> & { readonly node: AnyFunctionExpressionNode; };
type CallVisitorContext = Except<VisitorContext, 'node'> & { readonly node: CallExpression; };
type MochaCallsByNode = Readonly<WeakMap<Rule.Node, Readonly<ResolvedReferenceWithNameDetails>>>;

type CallExpressionDispatchers = {
    readonly config?: MochaVisitor | undefined;
    readonly testCase?: MochaVisitor | undefined;
    readonly testCaseCallback?: MochaCallbackVisitor | undefined;
    readonly suite?: MochaVisitor | undefined;
    readonly suiteCallback?: MochaCallbackVisitor | undefined;
    readonly hook?: MochaVisitor | undefined;
    readonly hookCallback?: MochaCallbackVisitor | undefined;
    readonly suiteOrTestCase?: MochaVisitor | undefined;
    readonly anyTestEntity?: MochaVisitor | undefined;
    readonly anyTestEntityCallback?: MochaCallbackVisitor | undefined;
};

type CallExpressionDispatcher = (reference: Readonly<ResolvedReferenceWithNameDetails>) => void;
type CallExpressionDispatchGroup = {
    readonly visitor: MochaVisitor | undefined;
    readonly callbackVisitor: MochaCallbackVisitor | undefined;
    readonly suiteOrTestCaseVisitor: MochaVisitor | undefined;
};
type CallExpressionListenerSet = {
    readonly mocha: CallExpressionDispatcher | undefined;
    readonly nonMocha: CallExpressionNodeVisitor | undefined;
    readonly generic: CallExpressionNodeVisitor | undefined;
};
type SplitMochaVisitors = {
    readonly nonMochaCallExpression: CallExpressionNodeVisitor | undefined;
    readonly nonMochaMemberExpression: MemberExpressionNodeVisitor | undefined;
    readonly mochaFunctionExpression: FunctionExpressionNodeVisitor | undefined;
    readonly enterDispatchers: Readonly<CallExpressionDispatchers>;
    readonly exitDispatchers: Readonly<CallExpressionDispatchers>;
    readonly genericVisitors: RemoveIndex<Rule.RuleListener>;
};

function createContext(reference: Readonly<ResolvedReferenceWithNameDetails>): Readonly<CallVisitorContext> {
    return {
        name: reference.name,
        node: reference.node,
        type: reference.nameDetails.type,
        config: reference.nameDetails.config,
        modifier: reference.nameDetails.modifier,
        interface: reference.nameDetails.interface
    };
}

function createMochaCallCache(
    references: readonly ResolvedReferenceWithNameDetails[]
): MochaCallsByNode {
    const cache = new WeakMap<Rule.Node, Readonly<ResolvedReferenceWithNameDetails>>();

    for (const reference of references) {
        cache.set(reference.node, reference);
    }

    return cache;
}

function dispatchCallback(
    visitor: MochaCallbackVisitor | undefined,
    context: Readonly<CallVisitorContext>
): void {
    if (visitor === undefined) {
        return;
    }

    const callbackNode = getFunctionExpressionLastArgument(context.node);

    if (callbackNode !== undefined) {
        visitor({ ...context, node: callbackNode });
    }
}

function dispatchSpecificCallExpressionContext(
    group: Readonly<CallExpressionDispatchGroup>,
    context: Readonly<CallVisitorContext>
): void {
    group.visitor?.(context);
    group.suiteOrTestCaseVisitor?.(context);
    dispatchCallback(group.callbackVisitor, context);
}

type DispatchGroup = Readonly<CallExpressionDispatchGroup> | undefined;
type DispatchGroups = Readonly<Record<Exclude<MochaEntityType, 'config'>, DispatchGroup>>;

function selectDispatchGroup(group: Readonly<CallExpressionDispatchGroup>, hasGeneralVisitors: boolean): DispatchGroup {
    const hasSpecificVisitor = group.visitor !== undefined ||
        group.callbackVisitor !== undefined ||
        group.suiteOrTestCaseVisitor !== undefined;
    return hasGeneralVisitors || hasSpecificVisitor ? group : undefined;
}

function createDispatchGroups(dispatchers: Readonly<CallExpressionDispatchers>): DispatchGroups {
    const hasGeneralVisitors = dispatchers.anyTestEntity !== undefined ||
        dispatchers.anyTestEntityCallback !== undefined;
    return {
        testCase: selectDispatchGroup({
            visitor: dispatchers.testCase,
            callbackVisitor: dispatchers.testCaseCallback,
            suiteOrTestCaseVisitor: dispatchers.suiteOrTestCase
        }, hasGeneralVisitors),
        suite: selectDispatchGroup({
            visitor: dispatchers.suite,
            callbackVisitor: dispatchers.suiteCallback,
            suiteOrTestCaseVisitor: dispatchers.suiteOrTestCase
        }, hasGeneralVisitors),
        hook: selectDispatchGroup({
            visitor: dispatchers.hook,
            callbackVisitor: dispatchers.hookCallback,
            suiteOrTestCaseVisitor: undefined
        }, hasGeneralVisitors)
    };
}

function createCallExpressionDispatcher(
    dispatchers: Readonly<CallExpressionDispatchers>
): CallExpressionDispatcher | undefined {
    const hasDispatcher = Object.values(dispatchers).some(function (dispatcher) {
        return dispatcher !== undefined;
    });

    if (!hasDispatcher) {
        return undefined;
    }

    const groups = createDispatchGroups(dispatchers);

    return function (reference): void {
        const { type } = reference.nameDetails;

        if (type === 'config') {
            dispatchers.config?.(createContext(reference));
            return;
        }

        const group = groups[type];
        if (group !== undefined) {
            const context = createContext(reference);
            dispatchSpecificCallExpressionContext(group, context);
            dispatchers.anyTestEntity?.(context);
            dispatchCallback(dispatchers.anyTestEntityCallback, context);
        }
    };
}

const findCallsOfConfiguredInterface = cachePerSourceAndSettings(function (context): MochaCallsByNode {
    const additionalNames = getAdditionalNames(context.settings);
    const interfaceToUse = getInterface(context.settings);
    const customNames = getCustomNameDetailsForInterface(additionalNames, interfaceToUse);

    return createMochaCallCache(findMochaVariableCalls(context, customNames, interfaceToUse, false));
});

const findCallsOfAllInterfaces = cachePerSourceAndSettings(function (context): MochaCallsByNode {
    const additionalNames = getAdditionalNames(context.settings);
    const interfaceToUse = getInterface(context.settings);

    if (interfaceToUse === 'require') {
        return findCallsOfConfiguredInterface(context);
    }

    const customNames = getAllCustomNameDetails(additionalNames);
    return createMochaCallCache(findMochaVariableCalls(context, customNames, interfaceToUse, true));
});

function splitMochaVisitors(visitors: Readonly<MochaVisitors>): Readonly<SplitMochaVisitors> {
    const {
        nonMochaCallExpression,
        nonMochaMemberExpression,
        mochaFunctionExpression,
        config,
        'config:exit': configExit,
        testCase,
        'testCase:exit': testCaseExit,
        testCaseCallback,
        'testCaseCallback:exit': testCaseCallbackExit,
        suite,
        'suite:exit': suiteExit,
        suiteCallback,
        'suiteCallback:exit': suiteCallbackExit,
        hook,
        'hook:exit': hookExit,
        hookCallback,
        'hookCallback:exit': hookCallbackExit,
        suiteOrTestCase,
        'suiteOrTestCase:exit': suiteOrTestCaseExit,
        anyTestEntity,
        'anyTestEntity:exit': anyTestEntityExit,
        anyTestEntityCallback,
        'anyTestEntityCallback:exit': anyTestEntityCallbackExit,
        ...genericVisitors
    } = visitors;

    return {
        nonMochaCallExpression,
        nonMochaMemberExpression,
        mochaFunctionExpression,
        enterDispatchers: {
            config,
            testCase,
            testCaseCallback,
            suite,
            suiteCallback,
            hook,
            hookCallback,
            suiteOrTestCase,
            anyTestEntity,
            anyTestEntityCallback
        },
        exitDispatchers: {
            config: configExit,
            testCase: testCaseExit,
            testCaseCallback: testCaseCallbackExit,
            suite: suiteExit,
            suiteCallback: suiteCallbackExit,
            hook: hookExit,
            hookCallback: hookCallbackExit,
            suiteOrTestCase: suiteOrTestCaseExit,
            anyTestEntity: anyTestEntityExit,
            anyTestEntityCallback: anyTestEntityCallbackExit
        },
        genericVisitors
    };
}

function createCallExpressionListener(
    mochaCallsByNode: MochaCallsByNode,
    listenerSet: Readonly<CallExpressionListenerSet>
): CallExpressionNodeVisitor | undefined {
    const { mocha, nonMocha, generic } = listenerSet;

    if (mocha === undefined && nonMocha === undefined) {
        return undefined;
    }

    return function (node) {
        const mochaCall = mochaCallsByNode.get(node);

        if (mochaCall === undefined) {
            nonMocha?.(node);
        } else {
            mocha?.(mochaCall);
        }
        generic?.(node);
    };
}

function createMemberExpressionListener(
    mochaCallsByNode: MochaCallsByNode,
    nonMocha: MemberExpressionNodeVisitor | undefined,
    generic: MemberExpressionNodeVisitor | undefined
): MemberExpressionNodeVisitor | undefined {
    if (nonMocha === undefined) {
        return undefined;
    }

    return function (node) {
        if (!mochaCallsByNode.has(node.parent)) {
            nonMocha(node);
        }
        generic?.(node);
    };
}

function createFunctionExpressionListener(
    mochaCallsByNode: MochaCallsByNode,
    mocha: FunctionExpressionNodeVisitor | undefined,
    generic: FunctionExpressionNodeVisitor | undefined
): FunctionExpressionNodeVisitor | undefined {
    if (mocha === undefined) {
        return undefined;
    }

    return function (node) {
        if (mochaCallsByNode.has(node.parent)) {
            mocha(node);
        }
        generic?.(node);
    };
}

function installCallListeners(
    mochaCallsByNode: MochaCallsByNode,
    splitVisitors: Readonly<SplitMochaVisitors>
): void {
    const { genericVisitors } = splitVisitors;
    const callListener = createCallExpressionListener(mochaCallsByNode, {
        mocha: createCallExpressionDispatcher(splitVisitors.enterDispatchers),
        nonMocha: splitVisitors.nonMochaCallExpression,
        generic: genericVisitors.CallExpression
    });
    const callExitListener = createCallExpressionListener(mochaCallsByNode, {
        mocha: createCallExpressionDispatcher(splitVisitors.exitDispatchers),
        nonMocha: undefined,
        generic: genericVisitors['CallExpression:exit']
    });
    if (callListener !== undefined) {
        genericVisitors.CallExpression = callListener;
    }
    if (callExitListener !== undefined) {
        genericVisitors['CallExpression:exit'] = callExitListener;
    }
}

function combineVisitors(
    mochaCallsByNode: MochaCallsByNode,
    visitors: Readonly<MochaVisitors>
): Readonly<Rule.RuleListener> {
    const splitVisitors = splitMochaVisitors(visitors);
    const { genericVisitors } = splitVisitors;
    installCallListeners(mochaCallsByNode, splitVisitors);
    const memberListener = createMemberExpressionListener(
        mochaCallsByNode,
        splitVisitors.nonMochaMemberExpression,
        genericVisitors.MemberExpression
    );
    const functionListener = createFunctionExpressionListener(
        mochaCallsByNode,
        splitVisitors.mochaFunctionExpression,
        genericVisitors.FunctionExpression
    );
    if (memberListener !== undefined) {
        genericVisitors.MemberExpression = memberListener;
    }
    if (functionListener !== undefined) {
        genericVisitors.FunctionExpression = functionListener;
    }

    return genericVisitors;
}

export function createMochaVisitors(
    context: Readonly<Rule.RuleContext>,
    visitors: Readonly<MochaVisitors>
): Readonly<Rule.RuleListener> {
    return combineVisitors(findCallsOfConfiguredInterface(context), visitors);
}

export function createMochaVisitorsForAllInterfaces(
    context: Readonly<Rule.RuleContext>,
    visitors: Readonly<MochaVisitors>
): Readonly<Rule.RuleListener> {
    return combineVisitors(findCallsOfAllInterfaces(context), visitors);
}
