import { findVariable } from '@eslint-community/eslint-utils';
import type { AST, Rule, SourceCode } from 'eslint';
import type { BlockStatement, ImportDeclaration, Program } from 'estree';
import { expectNodeLocation, expectNodeRange, getBodyInsertionPoint } from '../ast/node-location.ts';
import {
    expectCallExpression,
    getParentNode,
    isCallExpression,
    isIdentifier,
    isLiteral
} from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import {
    continuesPreviousStatement,
    endsWithSemicolon,
    getSeparatorAfterRemoval
} from '../ast/statement-separator.ts';
import type { TraversableNode } from '../ast/visit-child-nodes.ts';
import { getLastOrThrow } from '../list.ts';
import { getReferencesInRange, isWithinRange, retainsReferenceBinding } from '../ast/scoped-references.ts';

const hookNames: ReadonlySet<string> = new Set([
    'before',
    'beforeEach',
    'after',
    'afterEach',
    'suiteSetup',
    'setup',
    'teardown',
    'suiteTeardown'
]);

const titledCallArity = 2;

export function insertSetupAfterDirectives(
    sourceCode: Readonly<SourceCode>,
    fixer: Readonly<Rule.RuleFixer>,
    body: Readonly<BlockStatement>,
    setup: string
): Rule.Fix {
    const { offset, terminator } = getBodyInsertionPoint(sourceCode, body);
    return fixer.insertTextAfterRange([ offset, offset ], `${terminator}\n${setup}\n`);
}

function isUntitledHook(node: Extract<Rule.Node, { readonly type: 'CallExpression'; }>): boolean {
    return isIdentifier(node.callee) && hookNames.has(node.callee.name);
}

function hasLiteralTitle(node: Extract<Rule.Node, { readonly type: 'CallExpression'; }>): boolean {
    const title = getLastOrThrow(node.arguments.slice(0, 1));
    return node.arguments.length === titledCallArity && isLiteral(title) && typeof title.value === 'string';
}

function hasStaticRegistrationArguments(node: Extract<Rule.Node, { readonly type: 'CallExpression'; }>): boolean {
    const callback = node.arguments.at(-1);
    if (callback?.type !== 'ArrowFunctionExpression' && callback?.type !== 'FunctionExpression') {
        return false;
    }

    return node.arguments.length === 1 ? isUntitledHook(node) : hasLiteralTitle(node);
}

type ExpressionStatement = Extract<Rule.Node, { readonly type: 'ExpressionStatement'; }>;

export function getMochaStatement(node: Rule.Node): ExpressionStatement | null {
    if (!isCallExpression(node) || !isIdentifier(node.callee) || !hasStaticRegistrationArguments(node)) {
        return null;
    }

    const parent = getParentNode(node);
    return parent.type === 'ExpressionStatement' ? parent : null;
}

function isSuiteConstructor(node: Readonly<TraversableNode>): boolean {
    return isIdentifier(node) && (node.name === 'describe' || node.name === 'suite');
}

function isMochaImport(statement: Readonly<Program['body'][number]>): statement is ImportDeclaration {
    return statement.type === 'ImportDeclaration' && statement.source.value === 'mocha';
}

function findImportedConstructor(source: Readonly<SourceCode>): string | null {
    const declarations = source.ast.body.filter(isMochaImport);
    const specifier = declarations
        .flatMap(function (statement) {
            return statement.specifiers;
        })
        .find(function (item) {
            return item.type === 'ImportSpecifier' && isSuiteConstructor(item.imported);
        });
    return specifier?.local.name ?? null;
}

function getSuiteConstructor(source: Readonly<SourceCode>, statement: Rule.Node, interfaceName: string): string | null {
    if (interfaceName === 'require') {
        return findImportedConstructor(source);
    }

    const name = interfaceName === 'TDD' ? 'suite' : 'describe';
    return (findVariable(source.getScope(statement), name)?.defs.length ?? 0) === 0 ? name : null;
}

export function getStatementWithComments(
    sourceCode: Readonly<SourceCode>,
    statement: Rule.Node
): [number, number] {
    const [ start, end ] = expectNodeRange(statement);
    const before = sourceCode.getTokenBefore(statement);
    const leading = sourceCode.getCommentsBefore(statement).find(function (comment) {
        return expectNodeLocation(comment).start.line !== before?.loc.end.line;
    });
    const { line } = expectNodeLocation(statement).end;
    const trailing = sourceCode.getCommentsAfter(statement).findLast(function (comment) {
        return expectNodeLocation(comment).start.line === line;
    });
    return [
        leading === undefined ? start : expectNodeRange(leading)[0],
        trailing === undefined ? end : expectNodeRange(trailing)[1]
    ];
}

export function getTrailingLineBreak(source: Readonly<SourceCode>, statement: Rule.Node, end: number): string {
    const endsWithLineComment = source.getCommentsAfter(statement).some(function (comment) {
        return comment.type === 'Line' && expectNodeRange(comment)[1] === end;
    });
    return endsWithLineComment ? '\n' : '';
}

export function getTakenOverSemicolon(
    source: Readonly<SourceCode>,
    previousLast: Rule.Node,
    newLast: Rule.Node
): string {
    return endsWithSemicolon(source, previousLast) && !endsWithSemicolon(source, newLast) ? ';' : '';
}

export function getTextWithTerminator(
    source: Readonly<SourceCode>,
    statement: Rule.Node,
    terminator: string
): string {
    const [ start, end ] = getStatementWithComments(source, statement);
    const [ , statementEnd ] = expectNodeRange(statement);
    return source.text.slice(start, statementEnd) + terminator + source.text.slice(statementEnd, end);
}

function getFirstTokenAfterDirectives(
    source: Readonly<SourceCode>,
    body: Readonly<BlockStatement>
): AST.Token | null {
    const { offset } = getBodyInsertionPoint(source, body);
    return source.getFirstToken(body, {
        filter(token) {
            return token.range[0] >= offset;
        }
    });
}

export function insertStatementsAfterDirectives(
    source: Readonly<SourceCode>,
    fixer: Readonly<Rule.RuleFixer>,
    body: Readonly<BlockStatement>,
    statements: readonly Rule.Node[]
): Rule.Fix {
    const last = getLastOrThrow(statements);
    const needsSemicolon = !endsWithSemicolon(source, last) &&
        continuesPreviousStatement(getFirstTokenAfterDirectives(source, body));
    const texts = statements.map(function (statement) {
        return getTextWithTerminator(source, statement, needsSemicolon && statement === last ? ';' : '');
    });
    return insertSetupAfterDirectives(source, fixer, body, texts.join('\n'));
}

type WrapOptions = {
    readonly interfaceName: string;
    readonly title: string;
    readonly desc: string;
};

function areAdjacent(first: Rule.Node, statements: readonly Rule.Node[]): boolean {
    const parent = getParentNode(first);
    if (parent.type !== 'Program' && parent.type !== 'BlockStatement') {
        return false;
    }
    const start = parent.body.findIndex(function (member) {
        return Object.is(member, first);
    });
    return statements.every(function (statement, index) {
        return Object.is(parent.body[start + index], statement);
    });
}

function uniqueTitle(text: string, title: string): string {
    let candidate = title;
    let suffix = 1;
    while (text.includes(JSON.stringify(candidate)) || text.includes(`'${candidate}'`)) {
        suffix += 1;
        candidate = `${title} ${String(suffix)}`;
    }
    return candidate;
}

export function suggestWrappingStatements(
    source: Readonly<SourceCode>,
    statements: readonly Rule.Node[],
    options: Readonly<WrapOptions>
): NonNullable<Rule.ReportDescriptor['suggest']> {
    const [ first ] = statements;
    if (first === undefined || !areAdjacent(first, statements)) {
        return [];
    }

    const constructorName = getSuiteConstructor(source, first, options.interfaceName);
    if (constructorName === null) {
        return [];
    }

    const [ start ] = getStatementWithComments(source, first);
    const [ , end ] = getStatementWithComments(source, getLastOrThrow(statements));
    return [ {
        desc: options.desc,
        fix(fixer) {
            const body = source.text.slice(start, end);
            const title = uniqueTitle(source.text, options.title);
            return fixer.replaceTextRange(
                [ start, end ],
                `${constructorName}(${JSON.stringify(title)}, function () {\n${body}\n});`
            );
        }
    } ];
}

type MoveOptions = { readonly desc: string; readonly title: string | null; };

function retainsBindings(source: Readonly<SourceCode>, statement: Rule.Node, after: Rule.Node): boolean {
    const range = expectNodeRange(statement);
    return getReferencesInRange(source, range).every(function (reference) {
        if (reference.identifier.name === 'eval') {
            return false;
        }
        const movesWithStatement = reference.resolved?.defs.some(function (definition) {
            return isWithinRange(definition.name, range);
        }) === true;
        return movesWithStatement || retainsReferenceBinding(source, reference, after);
    });
}

function renameTitle(
    source: Readonly<SourceCode>,
    statement: ExpressionStatement,
    title: string | null,
    range: readonly [number, number]
): string {
    const [ start, end ] = range;
    if (title === null) {
        return source.text.slice(start, end);
    }
    const target = getLastOrThrow(expectCallExpression(asRuleNode(statement.expression)).arguments.slice(0, 1));
    const [ from, to ] = expectNodeRange(target);
    return source.text.slice(start, from) + JSON.stringify(title) + source.text.slice(to, end);
}

function makeMovedText(
    source: Readonly<SourceCode>,
    statement: ExpressionStatement,
    title: string | null
): string {
    const [ start, trailingEnd ] = getStatementWithComments(source, statement);
    const [ , end ] = expectNodeRange(statement);
    const terminator = endsWithSemicolon(source, statement) ? '' : ';';
    const trailing = source.text.slice(end, trailingEnd);
    return renameTitle(source, statement, title, [ start, end ]) + terminator + trailing +
        getTrailingLineBreak(source, statement, trailingEnd);
}

export function suggestMovingStatement(
    source: Readonly<SourceCode>,
    statement: ExpressionStatement,
    after: Rule.Node,
    options: Readonly<MoveOptions>
): NonNullable<Rule.ReportDescriptor['suggest']> {
    if (!retainsBindings(source, statement, after)) {
        return [];
    }
    const removeRange = getStatementWithComments(source, statement);
    const [ , insertAfter ] = getStatementWithComments(source, after);
    const moved = makeMovedText(source, statement, options.title);
    return [ {
        desc: options.desc,
        fix(fixer) {
            return [
                fixer.replaceTextRange(removeRange, getSeparatorAfterRemoval(source, statement)),
                fixer.insertTextAfterRange([ insertAfter, insertAfter ], `\n${moved}`)
            ];
        }
    } ];
}
