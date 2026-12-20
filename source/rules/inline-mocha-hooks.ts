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
const titledCallArity = 2;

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

type Fixture = {
    readonly declaration: Rule.Node;
    readonly initialization: number;
};

type HookSelection = {
    readonly singleTest: boolean;
    readonly allowed: ReadonlySet<string>;
    readonly handled: WeakSet<Rule.Node>;
    readonly suiteBodies: Readonly<WeakSet<Rule.Node>>;
};

function isEligibleCallback(
    node: Readonly<TraversableNode> | undefined
): node is AnyFunction & { readonly body: BlockStatement; } {
    if (node === undefined || !isFunction(node) || !isBlockStatement(node.body)) {
        return false;
    }

    return node.params.length === 0 && (node.type === 'ArrowFunctionExpression' || node.generator !== true);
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
    return args.length === 1 || args.length === titledCallArity && args[0]?.type === 'Literal';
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

function isStraightLineHook(hook: Readonly<Registration>, sourceCode: Readonly<SourceCode>): boolean {
    if (
        hook.body.body.some(function (statement) {
            return statement.type !== 'ExpressionStatement';
        })
    ) {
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

function isUntypedBinding(
    node: Readonly<TraversableNode> | undefined
): node is Extract<TraversableNode, { readonly type: 'Identifier'; }> {
    return node?.type === 'Identifier' && Object.getOwnPropertyDescriptor(node, 'typeAnnotation')?.value === undefined;
}

function getFixtureName(declaration: Readonly<Rule.Node>): string | null {
    if (
        declaration.type !== 'VariableDeclaration' || declaration.declarations.length !== 1 ||
        declaration.kind === 'const'
    ) {
        return null;
    }
    const item = getLastOrThrow(declaration.declarations);
    return item.init === null && isUntypedBinding(item.id) ? item.id.name : null;
}

function findSingleWrite(variable: Readonly<Scope.Variable>): Readonly<Scope.Reference> | null {
    const writes = variable.references.filter(function (reference) {
        return reference.isWrite();
    });
    return writes.length === 1 ? getLastOrThrow(writes) : null;
}

function findSetupAssignment(write: Readonly<Scope.Reference>, setup: readonly Registration[]): Rule.Node | null {
    const assignment = getParentNode(asRuleNode(write.identifier));
    if (assignment.type !== 'AssignmentExpression' || assignment.operator !== '=') {
        return null;
    }
    const statement = getParentNode(assignment);
    if (expectNodeRange(statement)[0] !== expectNodeRange(assignment)[0]) {
        return null;
    }
    const setupContainsStatement = setup.some(function (hook) {
        return Object.is(hook.body, getParentNode(statement));
    });
    return setupContainsStatement ? assignment : null;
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

function readFixtureWrite(
    source: Readonly<SourceCode>,
    declaration: Rule.Node,
    calls: Readonly<SuiteRegistrations>
): Readonly<Scope.Reference> | null {
    const variable = getLastOrThrow(source.getDeclaredVariables(declaration));
    const write = findSingleWrite(variable);
    return write !== null && onlyUsesFixtureWithinTests(variable, write, calls) ? write : null;
}

function findFixtureAssignments(
    source: Readonly<SourceCode>,
    declaration: Rule.Node,
    calls: Readonly<SuiteRegistrations>
): Fixture | null {
    const name = getFixtureName(declaration);
    const comments = [ ...source.getCommentsInside(declaration), ...source.getCommentsBefore(declaration) ];
    if (name === null || comments.length > 0) {
        return null;
    }
    const write = readFixtureWrite(source, declaration, calls);
    const assignment = write === null ? null : findSetupAssignment(write, calls.setup);
    return assignment === null ? null : { declaration, initialization: expectNodeRange(assignment)[0] };
}

function hasUnsupportedWrite(hook: Readonly<Registration>): boolean {
    const expressions = hook.body.body.filter(function (statement) {
        return statement.type === 'ExpressionStatement';
    });
    return expressions.some(function ({ expression }) {
        return expression.type === 'AssignmentExpression' && expression.left.type === 'MemberExpression';
    });
}

function canInlineHook(
    sourceCode: Readonly<SourceCode>,
    hook: Readonly<Registration>,
    tests: readonly Registration[],
    initializations: ReadonlySet<number>
): boolean {
    if (hasUnsupportedWrite(hook)) {
        return false;
    }

    const references = getReferencesInRange(sourceCode, expectNodeRange(hook.body));
    return references.every(function (reference) {
        const [ offset ] = expectNodeRange(reference.identifier);
        if (reference.isWrite() && !initializations.has(offset)) {
            return false;
        }
        return tests.every(function (test) {
            return retainsReferenceBinding(sourceCode, reference, asRuleNode(test.body));
        });
    });
}

function hasTerminator(source: Readonly<SourceCode>, hook: Readonly<Registration>): boolean {
    const last = hook.body.body.at(-1);
    return last === undefined || source.getLastToken(asRuleNode(last))?.value === ';';
}

function getHookBody(
    sourceCode: Readonly<SourceCode>,
    hook: Readonly<Registration>,
    initializations: ReadonlySet<number>
): string {
    const [ start, end ] = expectNodeRange(hook.body);
    let text = sourceCode.text.slice(start + 1, end - 1);
    const offsets = Array
        .from(initializations)
        .filter(function (offset) {
            return start < offset && offset < end;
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
    initializations: ReadonlySet<number>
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
    readonly initializations: ReadonlySet<number>;
};

function assignFixtures(
    source: Readonly<SourceCode>,
    block: Readonly<BlockStatement>,
    calls: Readonly<SuiteRegistrations>,
    hooks: readonly Registration[]
): Inlining | null {
    const fixtures = block.body.flatMap(function (member) {
        const fixture = findFixtureAssignments(source, asRuleNode(member), calls);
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
    statement: Rule.Node,
    selection: Readonly<HookSelection>
): Inlining | null {
    const calls = getSuiteRegistrations(block, context);
    if (calls === null || selection.singleTest && calls.tests.length !== 1) {
        return null;
    }
    const hooks = [ ...calls.setup, ...calls.teardown ];
    const { sourceCode } = context;
    if (
        hooks.every(function (hook) {
            return hook.statement !== statement;
        }) ||
        !canInlineSuite(sourceCode, calls, hooks, selection)
    ) {
        return null;
    }
    return assignFixtures(sourceCode, block, calls, hooks);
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
    const statement = getParentNode(call);
    const block = getParentNode(statement);
    if (block.type !== 'BlockStatement' || !selection.suiteBodies.has(block) || selection.handled.has(block)) {
        return [];
    }
    const plan = planInlining(context, block, statement, selection);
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
    allowed: ReadonlySet<string>,
    singleTest: boolean
): HookInlining {
    const suiteBodies = new WeakSet<Rule.Node>();
    const handled = new WeakSet<Rule.Node>();

    return {
        trackSuite({ node }) {
            if (node.body.type === 'BlockStatement') {
                suiteBodies.add(asRuleNode(node.body));
            }
        },
        suggest(node) {
            return suggestInliningMochaHooks(context, node, { allowed, singleTest, suiteBodies, handled });
        }
    };
}
