import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, Scope, SourceCode } from 'eslint';
import type { BlockStatement } from 'estree';
import { expectNodeRange } from '../ast/node-location.ts';
import { getParentNode, isFunction } from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import type { TraversableNode } from '../ast/visit-child-nodes.ts';
import { getLastOrThrow } from '../list.ts';
import { getReferencesInRange, isWithinRange, retainsReferenceBinding } from '../ast/scoped-references.ts';
import { getMochaStatement } from './mocha-structure-suggestion.ts';

const testNames = new Set([ 'it', 'specify', 'test' ]);
type Suggestion = Readonly<NonNullable<Rule.ReportDescriptor['suggest']>[number]>;

function findDirectStatement(node: Rule.Node): Rule.Node | null {
    const parent = getParentNode(node);
    if (parent.type === 'BlockStatement') {
        return node;
    }
    return isFunction(parent) ? null : findDirectStatement(parent);
}

function hasFixtureInitializer(statement: Readonly<Rule.Node>): boolean {
    return statement.type === 'VariableDeclaration' && statement.kind === 'const' &&
        statement.declarations.length === 1 && statement.declarations[0]?.id.type === 'Identifier';
}

function isMovableSetup(source: Readonly<SourceCode>, statement: Readonly<Rule.Node>): boolean {
    return (statement.type === 'ExpressionStatement' || hasFixtureInitializer(statement)) &&
        source.getCommentsBefore(statement).length === 0 && source.getCommentsAfter(statement).length === 0 &&
        !/\b(?:this|super|await|yield)\b/u.test(source.getText(statement));
}

function getBlockBody(callback: Readonly<TraversableNode> | undefined): BlockStatement | null {
    return callback !== undefined && isFunction(callback) && callback.body.type === 'BlockStatement'
        ? callback.body
        : null;
}

function readTestCallback(call: Readonly<Rule.Node>): BlockStatement | null {
    if (call.type !== 'CallExpression' || call.callee.type !== 'Identifier' || getMochaStatement(call) === null) {
        return null;
    }
    const callback = call.arguments.at(-1);
    return getBlockBody(callback);
}

function isGlobalTestCall(source: Readonly<SourceCode>, call: Readonly<Rule.Node>): boolean {
    if (call.type !== 'CallExpression' || call.callee.type !== 'Identifier') {
        return false;
    }
    const { name } = call.callee;
    const binding = findVariable(source.getScope(call), name);
    return testNames.has(name) && (binding?.defs.length ?? 0) === 0;
}

function getTestBody(source: Readonly<SourceCode>, statement: Rule.Node): BlockStatement | null {
    if (statement.type !== 'ExpressionStatement') {
        return null;
    }
    const call = asRuleNode(statement.expression);
    return isGlobalTestCall(source, call) ? readTestCallback(call) : null;
}

function collectTestBodies(
    source: Readonly<SourceCode>,
    block: Readonly<BlockStatement>,
    setup: Readonly<Rule.Node>
): readonly BlockStatement[] {
    const tests = block
        .body
        .filter(function (member) {
            return !Object.is(member, setup);
        })
        .map(function (member) {
            return getTestBody(source, asRuleNode(member));
        });
    const supported = tests.every(function (body): body is BlockStatement {
        return body !== null;
    });
    return supported ? tests : [];
}

function canMoveFixtureReferences(
    source: Readonly<SourceCode>,
    variable: Readonly<Scope.Variable>,
    name: string,
    tests: readonly BlockStatement[]
): boolean {
    const ranges = tests.map(expectNodeRange);
    return variable.references.every(function (reference) {
        return reference.init === true || ranges.some(function (range) {
            return isWithinRange(reference.identifier, range);
        });
    }) && tests.every(function (body) {
        return findVariable(source.getScope(asRuleNode(body)), name) === variable;
    });
}

function canLocalizeFixture(
    source: Readonly<SourceCode>,
    statement: Readonly<Rule.Node>,
    tests: readonly BlockStatement[]
): boolean {
    const binding = statement.type === 'VariableDeclaration' ? statement.declarations[0]?.id : undefined;
    if (binding?.type !== 'Identifier') {
        return true;
    }
    const variable = getLastOrThrow(source.getDeclaredVariables(statement));
    return canMoveFixtureReferences(source, variable, binding.name, tests);
}

function retainsSetupBindings(
    source: Readonly<SourceCode>,
    statement: Readonly<Rule.Node>,
    tests: readonly BlockStatement[]
): boolean {
    return getReferencesInRange(source, expectNodeRange(statement)).every(function (reference) {
        const { name } = reference.identifier;
        return name !== 'eval' && name !== 'arguments' && tests.every(function (body) {
            return retainsReferenceBinding(source, reference, asRuleNode(body));
        });
    });
}

function moveSetup(
    source: Readonly<SourceCode>,
    statement: Rule.Node,
    tests: readonly BlockStatement[]
): Suggestion {
    const terminator = source.getLastToken(statement)?.value === ';' ? '' : ';';
    const setup = source.getText(statement) + terminator;
    return {
        desc: 'Move setup into each test.',
        fix(fixer) {
            return [
                fixer.remove(statement),
                ...tests.map(function (body) {
                    const [ start ] = expectNodeRange(body);
                    return fixer.insertTextAfterRange([ start, start + 1 ], `\n${setup}\n`);
                })
            ];
        }
    };
}

function findMovableSuiteSetup(
    source: Readonly<SourceCode>,
    node: Rule.Node,
    handled: Readonly<WeakSet<Rule.Node>>
): Rule.Node | null {
    const statement = findDirectStatement(node);
    return statement === null || handled.has(statement) || !isMovableSetup(source, statement) ? null : statement;
}

function findEligibleTests(source: Readonly<SourceCode>, statement: Rule.Node): readonly BlockStatement[] {
    const block = getParentNode(statement);
    if (block.type !== 'BlockStatement' || !isFunction(getParentNode(block))) {
        return [];
    }
    const tests = collectTestBodies(source, block, statement);
    return canLocalizeFixture(source, statement, tests) && retainsSetupBindings(source, statement, tests) ? tests : [];
}

export function suggestMovingSuiteSetup(
    context: Readonly<Rule.RuleContext>,
    node: unknown,
    handled: WeakSet<Rule.Node>
): NonNullable<Rule.ReportDescriptor['suggest']> {
    const { sourceCode } = context;
    const statement = findMovableSuiteSetup(sourceCode, asRuleNode(node), handled);
    if (statement === null) {
        return [];
    }
    const tests = findEligibleTests(sourceCode, statement);
    if (tests.length === 0) {
        return [];
    }
    handled.add(statement);
    return [ moveSetup(sourceCode, statement, tests) ];
}
