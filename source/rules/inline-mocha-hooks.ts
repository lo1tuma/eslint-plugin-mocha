import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, SourceCode } from 'eslint';
import { expectNodeRange } from '../ast/node-location.ts';
import { type AnyFunction, type BlockStatement, getParentNode, isFunction } from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { getReferencesInRange, isWithinRange, retainsReferenceBinding } from '../ast/scoped-references.ts';
import { type TraversableNode, visitWithoutNestedFunctions } from '../ast/visit-child-nodes.ts';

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
): node is AnyFunction & { body: BlockStatement; } {
    if (node === undefined || !isFunction(node) || node.body.type !== 'BlockStatement') {
        return false;
    }

    return node.params.length === 0 && (node.type === 'ArrowFunctionExpression' || node.generator !== true);
}

function readRegistration(statement: Rule.Node, sourceCode: Readonly<SourceCode>): Registration | null {
    if (statement.type !== 'ExpressionStatement' || statement.expression.type !== 'CallExpression') {
        return null;
    }

    const { callee, optional, arguments: args } = statement.expression;
    const callback = args.at(-1);
    if (optional || callee.type !== 'Identifier' || !isEligibleCallback(callback)) {
        return null;
    }

    return args.length > titledCallArity || args.length === titledCallArity && args[0]?.type !== 'Literal' ||
            (findVariable(sourceCode.getScope(statement), callee.name)?.defs.length ?? 0) > 0
        ? null
        : { statement, name: callee.name, body: callback.body, async: callback.async === true };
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
    if (
        !calls.every(function (call): call is Registration {
            return call !== null;
        })
    ) {
        return null;
    }

    const activeInterface = getInterface(context.settings);
    const testNames = new Set(
        builtinNames
            .filter(function (entry) {
                return entry.interface === activeInterface && entry.type === 'testCase';
            })
            .map(function (entry) {
                return entry.path[0];
            })
    );
    const tests = calls.filter(function (call) {
        return testNames.has(call.name);
    });
    const hooks = calls.filter(function (call) {
        return Object.hasOwn(hookPhase, call.name);
    });
    if (tests.length === 0 || tests.length + hooks.length !== calls.length) {
        return null;
    }

    const sorted = hooks.toSorted(function (left, right) {
        return (hookPhase[left.name] ?? 0) - (hookPhase[right.name] ?? 0);
    });
    return {
        tests,
        setup: sorted.filter(function (call) {
            return (hookPhase[call.name] ?? 0) < firstTeardownPhase;
        }),
        teardown: sorted.filter(function (call) {
            return (hookPhase[call.name] ?? 0) >= firstTeardownPhase;
        })
    };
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
        node.type === 'Identifier' && (node.name === 'arguments' || node.name === 'eval');
}

function isStraightLineHook(hook: Readonly<Registration>, sourceCode: Readonly<SourceCode>): boolean {
    if (
        !hook.body.body.every(function (statement) {
            return statement.type === 'ExpressionStatement';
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
        if (node.type === 'ReturnStatement' && node.argument !== null) {
            valueReturns.push(node);
        }
    });
    return valueReturns.length > 0;
}

function findFixtureAssignments(
    sourceCode: Readonly<SourceCode>,
    declaration: Rule.Node,
    calls: Readonly<SuiteRegistrations>
): Fixture | null {
    if (declaration.type !== 'VariableDeclaration' || declaration.declarations.length !== 1) {
        return null;
    }

    const [ item ] = declaration.declarations;
    if (
        item?.id.type !== 'Identifier' || item.init !== null || declaration.kind === 'const' ||
        Object.getOwnPropertyDescriptor(item.id, 'typeAnnotation')?.value !== undefined
    ) {
        return null;
    }

    const variable = findVariable(sourceCode.getScope(declaration), item.id.name);
    const writes = variable?.references.filter(function (reference) {
        return reference.isWrite();
    }) ?? [];
    const [ write ] = writes;
    if (variable === null || write === undefined || writes.length !== 1) {
        return null;
    }

    const assignment = getParentNode(asRuleNode(write.identifier));
    if (assignment.type !== 'AssignmentExpression' || assignment.operator !== '=') {
        return null;
    }

    const statement = getParentNode(assignment);
    if (
        !calls.setup.some(function (hook) {
            return hook.body.body.some(function (member) {
                return Object.is(member, statement);
            });
        })
    ) {
        return null;
    }

    const testAndTeardownRanges = [ ...calls.teardown, ...calls.tests ].map(function (call) {
        return expectNodeRange(call.body);
    });
    const containsAllReferences = variable.references.every(function (reference) {
        return reference === write || testAndTeardownRanges.some(function (range) {
            return isWithinRange(reference.identifier, range);
        });
    });
    const comments = [ ...sourceCode.getCommentsInside(declaration), ...sourceCode.getCommentsBefore(declaration) ];
    if (!containsAllReferences || comments.length > 0) {
        return null;
    }

    return { declaration, initialization: expectNodeRange(assignment)[0] };
}

function hasUnsupportedWrite(hook: Readonly<Registration>): boolean {
    return hook.body.body.some(function (statement) {
        return statement.type === 'ExpressionStatement' &&
            statement.expression.type === 'AssignmentExpression' && statement
                    .expression
                    .left
                    .type === 'MemberExpression';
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

function getHookBody(
    sourceCode: Readonly<SourceCode>,
    hook: Readonly<Registration>,
    initializations: ReadonlySet<number>
): string {
    const [ start, end ] = expectNodeRange(hook.body);
    let text = sourceCode.text.slice(start + 1, end - 1);
    const offsets = Array.from(initializations).toSorted(function (left, right) {
        return right - left;
    });
    for (const offset of offsets) {
        if (start < offset && offset < end) {
            const index = offset - start - 1;
            text = `${text.slice(0, index)}const ${text.slice(index)}`;
        }
    }

    const last = hook.body.body.at(-1);
    const token = last === undefined ? null : sourceCode.getLastToken(asRuleNode(last));
    return token === null || token.value === ';' ? text : `${text}\n;`;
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
        const body = sourceCode.text.slice(start + 1, end - 1);
        const testCode = calls.teardown.length === 0 ? body : `\ntry {${body}\n} finally {${cleanup}\n}`;
        return fixer.replaceTextRange([ start, end ], `{${setup}\n${testCode}\n}`);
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
    return hooks.every(function (hook) {
        return canSelectHook(hook, sourceCode, selection);
    }) &&
        calls.tests.every(function (test) {
            return (!hasAsyncHooks || test.async) && (calls.teardown.length === 0 || !hasReturnValue(test, sourceCode));
        });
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

    const { sourceCode } = context;
    const calls = getSuiteRegistrations(block, context);
    if (calls === null || selection.singleTest && calls.tests.length !== 1) {
        return [];
    }

    const hooks = [ ...calls.setup, ...calls.teardown ];
    if (
        !hooks.some(function (hook) {
            return hook.statement === statement;
        }) ||
        !canInlineSuite(sourceCode, calls, hooks, selection)
    ) {
        return [];
    }

    const fixtures = block.body.flatMap(function (member) {
        const fixture = findFixtureAssignments(sourceCode, asRuleNode(member), calls);
        return fixture === null ? [] : [ fixture ];
    });
    const initializations = new Set(fixtures.map(function (fixture) {
        return fixture.initialization;
    }));
    if (
        !hooks.every(function (hook) {
            return canInlineHook(sourceCode, hook, calls.tests, initializations);
        })
    ) {
        return [];
    }

    selection.handled.add(block);
    const movesSuiteHooks = hooks.some(function (hook) {
        return hookPhase[hook.name] === 0 || hookPhase[hook.name] === lastSuitePhase;
    });
    return [ {
        desc: movesSuiteHooks
            ? 'Run suite setup and teardown in each test.'
            : 'Inline setup and teardown in each test.',
        fix(fixer) {
            return [
                ...hooks.map(function (hook) {
                    return fixer.remove(hook.statement);
                }),
                ...fixtures.map(function (fixture) {
                    return fixer.remove(fixture.declaration);
                }),
                ...editTests(sourceCode, fixer, calls, initializations)
            ];
        }
    } ];
}

type HookInlining = {
    readonly trackSuite: (visitor: Readonly<{ readonly node: AnyFunction; }>) => void;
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
