import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, Scope, SourceCode } from 'eslint';
import { expectNodeRange, getBodyInsertionPoint } from '../ast/node-location.ts';
import {
    type AnyFunction,
    type BlockStatement,
    getParentNode,
    isBlockStatement,
    isCallExpression,
    isFunction,
    isIdentifier,
    isReturnStatement
} from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { getReferencesInRange, isWithinRange, retainsReferenceBinding } from '../ast/scoped-references.ts';
import { type TraversableNode, visitWithoutNestedFunctions } from '../ast/visit-child-nodes.ts';

import { getLastOrThrow } from '../list.ts';
import { builtinNames } from '../mocha/descriptors.ts';
import { getInterface } from '../settings.ts';

const hookPhase: Readonly<Record<string, number>> = {
    before: 0,
    suiteSetup: 0,
    beforeEach: 1,
    setup: 1,
    afterEach: 2,
    teardown: 2,
    after: 3,
    suiteTeardown: 3
};
const firstTeardownPhase = 2;
const lastSuitePhase = 3;

type Registration = {
    readonly statement: Rule.Node;
    readonly name: string;
    readonly body: BlockStatement;
    readonly async: boolean;
};

type SuiteRegistrations = {
    readonly setup: readonly Registration[];
    readonly teardown: readonly Registration[];
    readonly tests: readonly Registration[];
};

type FixtureIdentifier = Readonly<Scope.Reference['identifier']>;

type Fixture = {
    readonly declaration: Rule.Node;
    readonly initialization: FixtureIdentifier;
};

type HookSelection = {
    readonly allowed: ReadonlySet<string>;
    readonly handled: WeakSet<Rule.Node>;
    readonly suiteCallbacks: Readonly<WeakSet<Rule.Node>>;
};

function isEligibleCallback(
    node: Readonly<TraversableNode> | undefined
): node is AnyFunction & { readonly body: BlockStatement; } {
    if (node === undefined || !isFunction(node) || !isBlockStatement(node.body)) {
        return false;
    }

    return node.params.length === 0 && node.generator !== true;
}

type RegistrationCall = {
    readonly name: string;
    readonly args: readonly Readonly<TraversableNode>[];
};

function readCall(statement: Readonly<Rule.Node>): RegistrationCall | null {
    if (statement.type !== 'ExpressionStatement' || !isCallExpression(statement.expression)) {
        return null;
    }
    const { callee, optional, arguments: args } = statement.expression;
    return !optional && isIdentifier(callee) ? { name: callee.name, args } : null;
}

function hasStaticArguments(args: readonly Readonly<TraversableNode>[]): boolean {
    const titles = args.slice(0, -1);
    return titles.length <= 1 && titles.every(function (title) {
        return title.type === 'Literal';
    });
}

function isGlobalCall(source: Readonly<SourceCode>, statement: Rule.Node, name: string): boolean {
    return (findVariable(source.getScope(statement), name)?.defs.length ?? 0) === 0;
}

function getRegisteredCallback(
    args: readonly Readonly<TraversableNode>[]
): AnyFunction & { readonly body: BlockStatement; } | null {
    const callback = args.at(-1);
    return isEligibleCallback(callback) && hasStaticArguments(args) ? callback : null;
}

function readRegistration(statement: Rule.Node, source: Readonly<SourceCode>): Registration | null {
    const call = readCall(statement);
    if (call === null) {
        return null;
    }
    const callback = getRegisteredCallback(call.args);
    if (callback === null || !isGlobalCall(source, statement, call.name)) {
        return null;
    }
    return { statement, name: call.name, body: callback.body, async: callback.async === true };
}

function getTestNames(context: Readonly<Rule.RuleContext>): ReadonlySet<string | undefined> {
    const activeInterface = getInterface(context.settings);
    return new Set(
        builtinNames
            .filter(function (entry) {
                return entry.interface === activeInterface && entry.type === 'testCase';
            })
            .map(function (entry) {
                return entry.path[0];
            })
    );
}

function groupRegistrations(
    calls: readonly Registration[],
    testNames: ReadonlySet<string | undefined>
): SuiteRegistrations | null {
    const tests = calls.filter(function (call) {
        return testNames.has(call.name);
    });
    const hooks = calls.flatMap(function (call) {
        const phase = hookPhase[call.name];
        return phase === undefined ? [] : { call, phase };
    });
    if (tests.length === 0 || tests.length + hooks.length !== calls.length) {
        return null;
    }

    const sorted = hooks.toSorted(function (left, right) {
        return left.phase - right.phase;
    });
    return {
        tests,
        setup: sorted
            .filter(function (hook) {
                return hook.phase < firstTeardownPhase;
            })
            .map(function (hook) {
                return hook.call;
            }),
        teardown: sorted
            .filter(function (hook) {
                return hook.phase >= firstTeardownPhase;
            })
            .map(function (hook) {
                return hook.call;
            })
    };
}

function getSuiteRegistrations(
    block: Readonly<BlockStatement>,
    context: Readonly<Rule.RuleContext>
): SuiteRegistrations | null {
    const statements = block.body.filter(function (member) {
        return member.type !== 'VariableDeclaration';
    });
    const calls = statements.map(function (member) {
        return readRegistration(asRuleNode(member), context.sourceCode);
    });
    const supported = calls.every(function (call): call is Registration {
        return call !== null;
    });
    return supported ? groupRegistrations(calls, getTestNames(context)) : null;
}

const excludedHookSyntax: ReadonlySet<string> = new Set([
    'ThisExpression',
    'Super',
    'MetaProperty',
    'ArrowFunctionExpression',
    'FunctionExpression'
]);

function usesExcludedHookSyntax(node: Readonly<TraversableNode>): boolean {
    return excludedHookSyntax.has(node.type) ||
        isIdentifier(node) && (node.name === 'arguments' || node.name === 'eval');
}

type AssignmentExpression = Extract<TraversableNode, { readonly type: 'AssignmentExpression'; }>;

function isAssignment(node: Readonly<TraversableNode>): node is AssignmentExpression {
    return node.type === 'AssignmentExpression';
}

function isInlineableStatement(statement: Readonly<BlockStatement['body'][number]>): boolean {
    return statement.type === 'ExpressionStatement' &&
        !(isAssignment(statement.expression) && statement.expression.left.type === 'MemberExpression');
}

function isStraightLineHook(hook: Readonly<Registration>, sourceCode: Readonly<SourceCode>): boolean {
    if (!hook.body.body.every(isInlineableStatement)) {
        return false;
    }

    const excluded: TraversableNode[] = [];
    visitWithoutNestedFunctions(sourceCode, hook.body, function (node) {
        if (usesExcludedHookSyntax(node)) {
            excluded.push(node);
        }
    });
    return excluded.length === 0;
}

function hasReturnValue(test: Readonly<Registration>, sourceCode: Readonly<SourceCode>): boolean {
    const valueReturns: TraversableNode[] = [];
    visitWithoutNestedFunctions(sourceCode, test.body, function (node) {
        if (isReturnStatement(node) && node.argument !== null) {
            valueReturns.push(node);
        }
    });
    return valueReturns.length > 0;
}

function declaresUntypedBinding(declaration: Readonly<Rule.Node>): boolean {
    if (declaration.type !== 'VariableDeclaration' || declaration.declarations.length !== 1) {
        return false;
    }
    const { id } = getLastOrThrow(declaration.declarations);
    return isIdentifier(id) && Object.getOwnPropertyDescriptor(id, 'typeAnnotation')?.value === undefined;
}

function findSingleWrite(variable: Readonly<Scope.Variable>): Readonly<Scope.Reference> | null {
    const writes = variable.references.filter(function (reference) {
        return reference.isWrite();
    });
    return writes.length === 1 ? getLastOrThrow(writes) : null;
}

function isAssignedInSetup(write: Readonly<Scope.Reference>, setup: readonly Registration[]): boolean {
    const assignment = getParentNode(asRuleNode(write.identifier));
    if (!isAssignment(assignment) || assignment.operator !== '=') {
        return false;
    }
    const statement = getParentNode(assignment);
    return expectNodeRange(statement)[0] === expectNodeRange(write.identifier)[0] && setup.some(function (hook) {
        return Object.is(hook.body, getParentNode(statement));
    });
}

function onlyUsesFixtureWithinTests(
    variable: Readonly<Scope.Variable>,
    write: Readonly<Scope.Reference>,
    calls: Readonly<SuiteRegistrations>
): boolean {
    const ranges = [ ...calls.teardown, ...calls.tests ].map(function (call) {
        return expectNodeRange(call.body);
    });
    return variable.references.every(function (reference) {
        return reference === write || ranges.some(function (range) {
            return isWithinRange(reference.identifier, range);
        });
    });
}

function readFixture(
    source: Readonly<SourceCode>,
    declaration: Rule.Node,
    calls: Readonly<SuiteRegistrations>
): Fixture | null {
    const comments = [ ...source.getCommentsInside(declaration), ...source.getCommentsBefore(declaration) ];
    if (!declaresUntypedBinding(declaration) || comments.length > 0) {
        return null;
    }
    const variable = getLastOrThrow(source.getDeclaredVariables(declaration));
    const write = findSingleWrite(variable);
    if (write === null || !onlyUsesFixtureWithinTests(variable, write, calls)) {
        return null;
    }
    return isAssignedInSetup(write, calls.setup) ? { declaration, initialization: write.identifier } : null;
}

function canInlineHook(
    sourceCode: Readonly<SourceCode>,
    hook: Readonly<Registration>,
    tests: readonly Registration[],
    initializations: ReadonlySet<FixtureIdentifier>
): boolean {
    const references = getReferencesInRange(sourceCode, expectNodeRange(hook.body));
    return references.every(function (reference) {
        if (reference.isWrite() && !initializations.has(reference.identifier)) {
            return false;
        }
        return tests.every(function (test) {
            return retainsReferenceBinding(sourceCode, reference, asRuleNode(test.body));
        });
    });
}

function hasTerminator(source: Readonly<SourceCode>, hook: Readonly<Registration>): boolean {
    const last = hook.body.body.at(-1);
    return last === undefined || source.getText(last).endsWith(';');
}

function getHookBody(
    sourceCode: Readonly<SourceCode>,
    hook: Readonly<Registration>,
    initializations: ReadonlySet<FixtureIdentifier>
): string {
    const range = expectNodeRange(hook.body);
    const [ start, end ] = range;
    let text = sourceCode.text.slice(start + 1, end - 1);
    const offsets = Array
        .from(initializations)
        .filter(function (identifier) {
            return isWithinRange(identifier, range);
        })
        .map(function (identifier) {
            return expectNodeRange(identifier)[0];
        })
        .toSorted(function (left, right) {
            return right - left;
        });
    for (const offset of offsets) {
        const index = offset - start - 1;
        text = `${text.slice(0, index)}const ${text.slice(index)}`;
    }

    return hasTerminator(sourceCode, hook) ? text : `${text}\n;`;
}

function editTests(
    sourceCode: Readonly<SourceCode>,
    fixer: Rule.RuleFixer,
    calls: Readonly<SuiteRegistrations>,
    initializations: ReadonlySet<FixtureIdentifier>
): Rule.Fix[] {
    const setup = calls
        .setup
        .map(function (hook) {
            return getHookBody(sourceCode, hook, initializations);
        })
        .join('\n');
    const cleanup = calls
        .teardown
        .map(function (hook) {
            return getHookBody(sourceCode, hook, initializations);
        })
        .join('\n');
    return calls.tests.map(function (test) {
        const [ start, end ] = expectNodeRange(test.body);
        const { offset, terminator } = getBodyInsertionPoint(sourceCode, test.body);
        const prologue = sourceCode.text.slice(start, offset);
        const separator = setup !== '' && offset > start + 1 ? '\n' : '';
        const body = sourceCode.text.slice(offset, end - 1);
        const testCode = calls.teardown.length === 0 ? body : `\ntry {${body}\n} finally {${cleanup}\n}`;
        return fixer.replaceTextRange([ start, end ], `${prologue}${terminator}${separator}${setup}\n${testCode}\n}`);
    });
}

function canSelectHook(
    hook: Readonly<Registration>,
    sourceCode: Readonly<SourceCode>,
    selection: Readonly<HookSelection>
): boolean {
    return !selection.allowed.has(`${hook.name}()`) && isStraightLineHook(hook, sourceCode) &&
        sourceCode.getCommentsBefore(hook.statement).length === 0 &&
        sourceCode.getCommentsAfter(hook.statement).length === 0;
}

function canInlineSuite(
    sourceCode: Readonly<SourceCode>,
    calls: Readonly<SuiteRegistrations>,
    hooks: readonly Registration[],
    selection: Readonly<HookSelection>
): boolean {
    const hasAsyncHooks = hooks.some(function (hook) {
        return hook.async;
    });
    const hooksSupported = hooks.every(function (hook) {
        return canSelectHook(hook, sourceCode, selection);
    });
    return hooksSupported && calls.tests.every(function (test) {
        return (!hasAsyncHooks || test.async) && (calls.teardown.length === 0 || !hasReturnValue(test, sourceCode));
    });
}

type Inlining = {
    readonly calls: SuiteRegistrations;
    readonly hooks: readonly Registration[];
    readonly fixtures: readonly Fixture[];
    readonly initializations: ReadonlySet<FixtureIdentifier>;
};

function assignFixtures(
    source: Readonly<SourceCode>,
    block: Readonly<BlockStatement>,
    calls: Readonly<SuiteRegistrations>,
    hooks: readonly Registration[]
): Inlining | null {
    const fixtures = block.body.flatMap(function (member) {
        const fixture = readFixture(source, asRuleNode(member), calls);
        return fixture === null ? [] : [ fixture ];
    });
    const initializations = new Set(fixtures.map(function (fixture) {
        return fixture.initialization;
    }));
    const unsupported = hooks.some(function (hook) {
        return !canInlineHook(source, hook, calls.tests, initializations);
    });
    return unsupported ? null : { calls, fixtures, initializations, hooks };
}

function planInlining(
    context: Readonly<Rule.RuleContext>,
    block: Readonly<BlockStatement>,
    selection: Readonly<HookSelection>
): Inlining | null {
    const calls = getSuiteRegistrations(block, context);
    if (calls === null) {
        return null;
    }
    const hooks = [ ...calls.setup, ...calls.teardown ];
    const { sourceCode } = context;
    return canInlineSuite(sourceCode, calls, hooks, selection) ? assignFixtures(sourceCode, block, calls, hooks) : null;
}

function applyInlining(
    source: Readonly<SourceCode>,
    plan: Readonly<Inlining>
): NonNullable<Rule.ReportDescriptor['suggest']> {
    const movesSuiteHooks = plan.hooks.some(function (hook) {
        return hookPhase[hook.name] === 0 || hookPhase[hook.name] === lastSuitePhase;
    });
    return [ {
        desc: movesSuiteHooks
            ? 'Run suite setup and teardown in each test.'
            : 'Inline setup and teardown in each test.',
        fix(fixer) {
            return [
                ...plan.hooks.map(function (hook) {
                    return fixer.remove(hook.statement);
                }),
                ...plan.fixtures.map(function (fixture) {
                    return fixer.remove(fixture.declaration);
                }),
                ...editTests(source, fixer, plan.calls, plan.initializations)
            ];
        }
    } ];
}

function suggestInliningMochaHooks(
    context: Readonly<Rule.RuleContext>,
    call: Rule.Node,
    selection: Readonly<HookSelection>
): NonNullable<Rule.ReportDescriptor['suggest']> {
    const block = getParentNode(getParentNode(call));
    if (
        !isBlockStatement(block) || !selection.suiteCallbacks.has(getParentNode(block)) || selection.handled.has(block)
    ) {
        return [];
    }
    const plan = planInlining(context, block, selection);
    if (plan === null) {
        return [];
    }
    selection.handled.add(block);
    return applyInlining(context.sourceCode, plan);
}

type SuiteCallback = { readonly node: AnyFunction; };

type HookInlining = {
    readonly trackSuite: (visitor: Readonly<SuiteCallback>) => void;
    readonly suggest: (node: Rule.Node) => NonNullable<Rule.ReportDescriptor['suggest']>;
};

export function createHookInlining(
    context: Readonly<Rule.RuleContext>,
    allowed: ReadonlySet<string>
): HookInlining {
    const suiteCallbacks = new WeakSet<Rule.Node>();
    const handled = new WeakSet<Rule.Node>();

    return {
        trackSuite({ node }) {
            suiteCallbacks.add(node);
        },
        suggest(node) {
            return suggestInliningMochaHooks(context, node, { allowed, suiteCallbacks, handled });
        }
    };
}
