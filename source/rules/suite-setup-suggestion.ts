import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, Scope, SourceCode } from 'eslint';
import { expectNodeRange } from '../ast/node-location.ts';
import {
    type BlockStatement,
    type CallExpression,
    getParentNode,
    isBlockStatement,
    isCallExpression,
    isFunction,
    isIdentifier
} from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { getLastOrThrow } from '../list.ts';
import { getReferencesInRange, isWithinRange, retainsReferenceBinding } from '../ast/scoped-references.ts';
import { getMochaStatement, insertSetupAfterDirectives } from './mocha-structure-suggestion.ts';

const testNames = new Set([ 'it', 'specify', 'test' ]);
type Suggestion = Readonly<NonNullable<Rule.ReportDescriptor['suggest']>[number]>;

type SuiteStatement = {
    readonly statement: Rule.Node;
    readonly suiteBody: BlockStatement;
};

function findSuiteStatement(node: Rule.Node): SuiteStatement | null {
    const parent = getParentNode(node);
    if (isBlockStatement(parent)) {
        return isFunction(getParentNode(parent)) ? { statement: node, suiteBody: parent } : null;
    }
    return isFunction(parent) ? null : findSuiteStatement(parent);
}

function isMovableStatement(statement: Readonly<Rule.Node>): boolean {
    if (statement.type !== 'VariableDeclaration') {
        return statement.type === 'ExpressionStatement';
    }
    return statement.kind === 'const' && statement.declarations.length === 1 &&
        getLastOrThrow(statement.declarations).id.type === 'Identifier';
}

function isMovableSetup(source: Readonly<SourceCode>, statement: Readonly<Rule.Node>): boolean {
    return isMovableStatement(statement) &&
        source.getCommentsBefore(statement).length === 0 && source.getCommentsAfter(statement).length === 0 &&
        !/\b(?:this|super|await|yield)\b/u.test(source.getText(statement));
}

function isGlobalTestCall(source: Readonly<SourceCode>, node: Rule.Node): node is CallExpression {
    return isCallExpression(node) && isIdentifier(node.callee) && testNames.has(node.callee.name) &&
        (findVariable(source.getScope(node), node.callee.name)?.defs.length ?? 0) === 0;
}

function getTestBody(source: Readonly<SourceCode>, statement: Readonly<Rule.Node>): BlockStatement | null {
    if (statement.type !== 'ExpressionStatement') {
        return null;
    }
    const call = asRuleNode(statement.expression);
    if (!isGlobalTestCall(source, call) || getMochaStatement(call) === null) {
        return null;
    }
    const callback = getLastOrThrow(call.arguments);
    return isFunction(callback) && isBlockStatement(callback.body) ? callback.body : null;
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
    tests: readonly BlockStatement[]
): boolean {
    const ranges = tests.map(expectNodeRange);
    return variable.references.every(function (reference) {
        return reference.init === true || ranges.some(function (range) {
            return isWithinRange(reference.identifier, range);
        });
    }) && tests.every(function (body) {
        return findVariable(source.getScope(body), variable.name) === variable;
    });
}

function canLocalizeFixture(
    source: Readonly<SourceCode>,
    statement: Readonly<Rule.Node>,
    tests: readonly BlockStatement[]
): boolean {
    return source.getDeclaredVariables(statement).every(function (variable) {
        return canMoveFixtureReferences(source, variable, tests);
    });
}

function retainsSetupBindings(
    source: Readonly<SourceCode>,
    statement: Readonly<Rule.Node>,
    tests: readonly BlockStatement[]
): boolean {
    return getReferencesInRange(source, expectNodeRange(statement)).every(function (reference) {
        const { name } = reference.identifier;
        return name !== 'eval' && name !== 'arguments' && tests.every(function (body) {
            return retainsReferenceBinding(source, reference, body);
        });
    });
}

function moveSetup(
    source: Readonly<SourceCode>,
    statement: Rule.Node,
    tests: readonly BlockStatement[]
): Suggestion {
    const text = source.getText(statement);
    const setup = text.endsWith(';') ? text : `${text};`;
    return {
        desc: 'Move setup into each test.',
        fix(fixer) {
            return [
                fixer.remove(statement),
                ...tests.map(function (body) {
                    return insertSetupAfterDirectives(source, fixer, body, setup);
                })
            ];
        }
    };
}

function findEligibleTests(
    source: Readonly<SourceCode>,
    setup: Readonly<SuiteStatement>
): readonly BlockStatement[] {
    const { statement, suiteBody } = setup;
    const tests = collectTestBodies(source, suiteBody, statement);
    return canLocalizeFixture(source, statement, tests) && retainsSetupBindings(source, statement, tests) ? tests : [];
}

export function suggestMovingSuiteSetup(
    context: Readonly<Rule.RuleContext>,
    node: unknown,
    handled: WeakSet<Rule.Node>
): NonNullable<Rule.ReportDescriptor['suggest']> {
    const { sourceCode } = context;
    const setup = findSuiteStatement(asRuleNode(node));
    if (setup === null || handled.has(setup.statement) || !isMovableSetup(sourceCode, setup.statement)) {
        return [];
    }
    const tests = findEligibleTests(sourceCode, setup);
    if (tests.length === 0) {
        return [];
    }
    handled.add(setup.statement);
    return [ moveSetup(sourceCode, setup.statement, tests) ];
}
