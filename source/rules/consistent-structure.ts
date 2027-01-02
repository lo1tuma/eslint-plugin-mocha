import type { Rule } from 'eslint';
import { createMochaVisitors, type VisitorContext } from '../ast/mocha-visitors.ts';
import {
    type AnyFunction,
    isBlockStatement,
    isFunction,
    isProgram,
    type Program
} from '../ast/node-types.ts';
import { getLastOrThrow } from '../list.ts';
import type { InferSchemaOption, RuleContextWithOption } from '../rule-options.d.ts';
import { suggestStructure } from './consistent-structure-suggestion.ts';
import {
    getTopLevelMochaExpression as getDirectTopLevelMochaExpression,
    isDirectStatementInScope
} from './direct-mocha-statement.ts';

const optionSchema = {
    type: 'object',
    properties: {
        hookOrder: {
            type: 'string',
            enum: [ 'setup-teardown', 'off' ]
        },
        order: {
            type: 'string',
            enum: [ 'hooks-tests-suites', 'off' ]
        },
        disallowDuplicateHooks: {
            type: 'boolean'
        },
        disallowMixedTestsAndSuites: {
            type: 'boolean'
        }
    },
    additionalProperties: false
} as const;

type Option = InferSchemaOption<typeof optionSchema>;
type ResolvedOption = Option & {
    readonly disallowDuplicateHooks: boolean;
    readonly hookOrder: 'off' | 'setup-teardown';
    readonly order: 'hooks-tests-suites' | 'off';
    readonly disallowMixedTestsAndSuites: boolean;
};
type StructureEntityKind = 'hook' | 'suite' | 'testCase';
type OrderedHook = {
    readonly name: string;
    readonly rank: number;
};
type StructureLayer = {
    readonly hasReportedMixedStructure: boolean;
    readonly hasSeenSuite: boolean;
    readonly hasSeenTestCase: boolean;
    readonly latestPhaseHook: Readonly<OrderedHook> | null;
    readonly scopeNode: AnyFunction['body'] | Program;
    readonly usedHookNames: ReadonlySet<string>;
};
type DirectStructureContext = {
    readonly currentKind: StructureEntityKind;
    readonly currentLayer: Readonly<StructureLayer>;
};
type TrackedStructureContext = DirectStructureContext & {
    readonly visitorContext: Readonly<VisitorContext>;
};
type StructureTrackingOptions = Pick<
    ResolvedOption,
    'disallowDuplicateHooks' | 'disallowMixedTestsAndSuites' | 'hookOrder'
>;

const reportedSuggestions = new WeakMap<Rule.RuleContext, WeakMap<Rule.Node, Set<string>>>();

function structureSuggestions(
    context: Readonly<Rule.RuleContext>,
    node: Rule.Node,
    kind: 'duplicate' | 'hookOrder' | 'mixed' | 'order'
): NonNullable<Rule.ReportDescriptor['suggest']> {
    const handled = reportedSuggestions.get(context) ?? new WeakMap<Rule.Node, Set<string>>();
    reportedSuggestions.set(context, handled);
    return suggestStructure(context, node, kind, handled);
}

const defaultOption: ResolvedOption = {
    disallowDuplicateHooks: false,
    hookOrder: 'off',
    order: 'off',
    disallowMixedTestsAndSuites: false
};
const hookOrderRank: Readonly<Record<string, number>> = {
    'before()': 0,
    'suiteSetup()': 0,
    'beforeEach()': 1,
    'setup()': 1,
    'afterEach()': 2,
    'teardown()': 2,
    'after()': 3,
    'suiteTeardown()': 3
};

function createStructureLayer(scopeNode: Readonly<StructureLayer['scopeNode']>): Readonly<StructureLayer> {
    return {
        hasReportedMixedStructure: false,
        hasSeenSuite: false,
        hasSeenTestCase: false,
        latestPhaseHook: null,
        scopeNode,
        usedHookNames: new Set()
    };
}

type OrderViolation = 'unexpectedHookAfterSuite' | 'unexpectedHookAfterTest' | 'unexpectedTestAfterSuite';

function findHookOrderViolation(layer: Readonly<StructureLayer>): OrderViolation | null {
    if (layer.hasSeenSuite) {
        return 'unexpectedHookAfterSuite';
    }
    return layer.hasSeenTestCase ? 'unexpectedHookAfterTest' : null;
}

function findOrderViolation(layer: Readonly<StructureLayer>, currentKind: StructureEntityKind): OrderViolation | null {
    if (currentKind === 'hook') {
        return findHookOrderViolation(layer);
    }
    return currentKind === 'testCase' && layer.hasSeenSuite ? 'unexpectedTestAfterSuite' : null;
}

function shouldReportMixedStructure(layer: Readonly<StructureLayer>, currentKind: StructureEntityKind): boolean {
    return !layer.hasReportedMixedStructure &&
        (
            currentKind === 'suite' && layer.hasSeenTestCase ||
            currentKind === 'testCase' && layer.hasSeenSuite
        );
}

function getTerminalName(name: string): string {
    return name.slice(name.lastIndexOf('.') + 1);
}

function getOrderedHook(name: string): Readonly<OrderedHook> | null {
    const rank = hookOrderRank[getTerminalName(name)];

    if (rank === undefined) {
        return null;
    }

    return { name, rank };
}

function reportUnexpectedHookOrder(
    context: Readonly<Rule.RuleContext>,
    visitorContext: Readonly<VisitorContext>,
    previousHook: string
): void {
    context.report({
        node: visitorContext.node,
        messageId: 'unexpectedHookOrder',
        suggest: structureSuggestions(context, visitorContext.node, 'hookOrder'),
        data: { currentHook: visitorContext.name, previousHook }
    });
}

function getTrackedOrderedHook(
    currentKind: StructureEntityKind,
    visitorContext: Readonly<VisitorContext>
): Readonly<OrderedHook> | null {
    if (currentKind !== 'hook') {
        return null;
    }

    return getOrderedHook(visitorContext.name);
}

function isSuiteBodyLayer(layer: Readonly<StructureLayer>): boolean {
    return !isProgram(layer.scopeNode);
}

function getLatestPhaseHook(
    latestPhaseHook: Readonly<OrderedHook> | null,
    orderedHook: Readonly<OrderedHook> | null
): Readonly<OrderedHook> | null {
    if (orderedHook === null) {
        return latestPhaseHook;
    }

    return latestPhaseHook === null || orderedHook.rank > latestPhaseHook.rank ? orderedHook : latestPhaseHook;
}

function getUsedHookNames(
    layer: Readonly<StructureLayer>,
    currentKind: StructureEntityKind,
    visitorContext: Readonly<VisitorContext>
): Readonly<Set<string>> {
    const usedHookNames = new Set(layer.usedHookNames);

    if (currentKind === 'hook') {
        usedHookNames.add(visitorContext.name);
    }

    return usedHookNames;
}

function createTrackedLayer(
    layer: Readonly<StructureLayer>,
    trackedStructureContext: Readonly<TrackedStructureContext>,
    hasReportedMixedStructure: boolean
): Readonly<StructureLayer> {
    const { currentKind, visitorContext } = trackedStructureContext;

    return {
        hasReportedMixedStructure: layer.hasReportedMixedStructure || hasReportedMixedStructure,
        hasSeenSuite: layer.hasSeenSuite || currentKind === 'suite',
        hasSeenTestCase: layer.hasSeenTestCase || currentKind === 'testCase',
        latestPhaseHook: getLatestPhaseHook(
            layer.latestPhaseHook,
            getTrackedOrderedHook(currentKind, visitorContext)
        ),
        scopeNode: layer.scopeNode,
        usedHookNames: getUsedHookNames(layer, currentKind, visitorContext)
    };
}

function replaceCurrentLayer(
    layers: readonly StructureLayer[],
    nextLayer: Readonly<StructureLayer>
): readonly StructureLayer[] {
    return [ ...layers.slice(0, -1), nextLayer ];
}

function getDirectStructureContext(
    layers: readonly StructureLayer[],
    visitorContext: Readonly<VisitorContext>,
    currentKind: StructureEntityKind
): Readonly<DirectStructureContext> | null {
    const currentLayer = getLastOrThrow(layers);

    if (!isDirectStatementInScope(currentLayer.scopeNode, getDirectTopLevelMochaExpression(visitorContext.node))) {
        return null;
    }

    return {
        currentKind,
        currentLayer
    };
}

function reportMixedStructure(context: Readonly<Rule.RuleContext>, visitorContext: Readonly<VisitorContext>): void {
    context.report({
        node: visitorContext.node,
        messageId: 'unexpectedMixedTestsAndSuites',
        suggest: structureSuggestions(context, visitorContext.node, 'mixed')
    });
}

function reportDuplicateHook(context: Readonly<Rule.RuleContext>, visitorContext: Readonly<VisitorContext>): void {
    context.report({
        node: visitorContext.node,
        messageId: 'unexpectedDuplicateHook',
        suggest: structureSuggestions(context, visitorContext.node, 'duplicate'),
        data: { name: visitorContext.name }
    });
}

function reportMixedStructureIfNeeded(
    context: Readonly<Rule.RuleContext>,
    trackedStructureContext: Readonly<TrackedStructureContext>,
    disallowMixedTestsAndSuites: boolean
): boolean {
    const { currentKind, currentLayer, visitorContext } = trackedStructureContext;
    const shouldReport = isSuiteBodyLayer(currentLayer) &&
        disallowMixedTestsAndSuites &&
        shouldReportMixedStructure(currentLayer, currentKind);

    if (shouldReport) {
        reportMixedStructure(context, visitorContext);
    }

    return shouldReport;
}

function reportUnexpectedOrderIfNeeded(
    context: Readonly<Rule.RuleContext>,
    directStructureContext: Readonly<DirectStructureContext>,
    visitorContext: Readonly<VisitorContext>
): void {
    const { currentKind, currentLayer } = directStructureContext;
    const messageId = findOrderViolation(currentLayer, currentKind);

    if (messageId !== null && isSuiteBodyLayer(currentLayer)) {
        context.report({
            node: visitorContext.node,
            messageId,
            suggest: structureSuggestions(context, visitorContext.node, 'order')
        });
    }
}

function reportDuplicateHookIfNeeded(
    context: Readonly<Rule.RuleContext>,
    trackedStructureContext: Readonly<TrackedStructureContext>,
    disallowDuplicateHooks: boolean
): void {
    const { currentLayer, visitorContext } = trackedStructureContext;

    if (disallowDuplicateHooks && currentLayer.usedHookNames.has(visitorContext.name)) {
        reportDuplicateHook(context, visitorContext);
    }
}

function reportUnexpectedHookOrderIfNeeded(
    context: Readonly<Rule.RuleContext>,
    trackedStructureContext: Readonly<TrackedStructureContext>
): void {
    const { currentKind, currentLayer, visitorContext } = trackedStructureContext;
    const { latestPhaseHook } = currentLayer;
    const orderedHook = getTrackedOrderedHook(currentKind, visitorContext);

    if (orderedHook !== null && latestPhaseHook !== null && orderedHook.rank < latestPhaseHook.rank) {
        reportUnexpectedHookOrder(context, visitorContext, latestPhaseHook.name);
    }
}

function trackStructureLayer(
    context: Readonly<Rule.RuleContext>,
    layers: readonly StructureLayer[],
    trackedStructureContext: Readonly<TrackedStructureContext>,
    options: Readonly<StructureTrackingOptions>
): readonly StructureLayer[] {
    const { currentLayer } = trackedStructureContext;
    const { disallowDuplicateHooks, disallowMixedTestsAndSuites, hookOrder } = options;
    const reportsMixedStructure = reportMixedStructureIfNeeded(
        context,
        trackedStructureContext,
        disallowMixedTestsAndSuites
    );

    reportDuplicateHookIfNeeded(context, trackedStructureContext, disallowDuplicateHooks);
    if (hookOrder === 'setup-teardown') {
        reportUnexpectedHookOrderIfNeeded(context, trackedStructureContext);
    }
    return replaceCurrentLayer(
        layers,
        createTrackedLayer(currentLayer, trackedStructureContext, reportsMixedStructure)
    );
}

export const consistentStructureRule: Readonly<Rule.RuleModule> = {
    meta: {
        type: 'suggestion',
        docs: {
            description: 'Require consistent structure for Mocha test entities',
            recommended: true,
            url: 'https://github.com/lo1tuma/eslint-plugin-mocha/blob/main/documentation/rules/consistent-structure.md'
        },
        hasSuggestions: true,
        schema: [ optionSchema ],
        defaultOptions: [ defaultOption ],
        messages: {
            unexpectedHookAfterSuite: 'Unexpected hook after a child suite.',
            unexpectedHookAfterTest: 'Unexpected hook after a test case.',
            unexpectedDuplicateHook: 'Unexpected use of duplicate Mocha `{{name}}` hook',
            unexpectedHookOrder: 'Unexpected Mocha `{{currentHook}}` hook after `{{previousHook}}` hook.',
            unexpectedMixedTestsAndSuites: 'Unexpected mix of test cases and child suites at the same level.',
            unexpectedTestAfterSuite: 'Unexpected test case after a child suite.'
        },
        languages: [ 'js/js' ]
    },
    create(context: RuleContextWithOption<ResolvedOption>) {
        const { order, disallowDuplicateHooks, disallowMixedTestsAndSuites, hookOrder } = context.options[0];
        let layers: readonly StructureLayer[] = [ createStructureLayer(context.sourceCode.ast) ];

        function registerStructure(visitorContext: Readonly<VisitorContext>, currentKind: StructureEntityKind): void {
            const directStructureContext = getDirectStructureContext(layers, visitorContext, currentKind);

            if (directStructureContext === null) {
                return;
            }

            if (order === 'hooks-tests-suites') {
                reportUnexpectedOrderIfNeeded(context, directStructureContext, visitorContext);
            }

            layers = trackStructureLayer(
                context,
                layers,
                { ...directStructureContext, visitorContext },
                { disallowDuplicateHooks, disallowMixedTestsAndSuites, hookOrder }
            );
        }

        return createMochaVisitors(context, {
            suite(visitorContext) {
                registerStructure(visitorContext, 'suite');
            },

            suiteCallback(visitorContext) {
                const { node } = visitorContext;

                if (isFunction(node) && isBlockStatement(node.body)) {
                    layers = [ ...layers, createStructureLayer(node.body) ];
                }
            },

            'suiteCallback:exit'(visitorContext) {
                const { node } = visitorContext;

                if (isFunction(node) && isBlockStatement(node.body)) {
                    layers = layers.slice(0, -1);
                }
            },

            testCase(visitorContext) {
                registerStructure(visitorContext, 'testCase');
            },

            hook(visitorContext) {
                registerStructure(visitorContext, 'hook');
            }
        });
    }
};
