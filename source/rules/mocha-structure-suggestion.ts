import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, Scope, SourceCode } from 'eslint';
import type { BlockStatement, ImportDeclaration, Program } from 'estree';
import { expectNodeLocation, expectNodeRange, getBodyInsertionPoint } from '../ast/node-location.ts';
import { getParentNode, isCallExpression, isIdentifier, isLiteral } from '../ast/node-types.ts';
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
    const [ title ] = node.arguments;
    return node.arguments.length === titledCallArity && title !== undefined && isLiteral(title) &&
        typeof title.value === 'string';
}

function hasStaticRegistrationArguments(node: Extract<Rule.Node, { readonly type: 'CallExpression'; }>): boolean {
    const callback = node.arguments.at(-1);
    if (callback?.type !== 'ArrowFunctionExpression' && callback?.type !== 'FunctionExpression') {
        return false;
    }

    return node.arguments.length === 1 ? isUntitledHook(node) : hasLiteralTitle(node);
}

export function getMochaStatement(node: Rule.Node): Rule.Node | null {
    if (
        !isCallExpression(node) || node.optional || !isIdentifier(node.callee) ||
        !hasStaticRegistrationArguments(node)
    ) {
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

function findImportedConstructor(source: Readonly<SourceCode>, scope: Readonly<Scope.Scope>): string | null {
    const declarations = source.ast.body.filter(isMochaImport);
    const specifier = declarations
        .flatMap(function (statement) {
            return statement.specifiers;
        })
        .find(function (item) {
            if (item.type !== 'ImportSpecifier' || !isSuiteConstructor(item.imported)) {
                return false;
            }
            const binding = findVariable(scope, item.local.name);
            return binding?.defs.some(function (definition) {
                return definition.node === item;
            }) === true;
        });
    return specifier?.local.name ?? null;
}

function getSuiteConstructor(source: Readonly<SourceCode>, statement: Rule.Node, interfaceName: string): string | null {
    const scope = source.getScope(statement);
    if (interfaceName === 'require') {
        return findImportedConstructor(source, scope);
    }

    const name = interfaceName === 'TDD' ? 'suite' : 'describe';
    return (findVariable(scope, name)?.defs.length ?? 0) === 0 ? name : null;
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
    return start !== -1 && statements.every(function (statement, index) {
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
    const last = statements.at(-1);
    if (first === undefined || last === undefined || !areAdjacent(first, statements)) {
        return [];
    }

    const constructorName = getSuiteConstructor(source, first, options.interfaceName);
    if (constructorName === null) {
        return [];
    }

    const [ start ] = getStatementWithComments(source, first);
    const [ , end ] = getStatementWithComments(source, last);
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
    statement: Rule.Node,
    title: string | null,
    range: readonly [number, number]
): string {
    const [ start, end ] = range;
    if (title === null || statement.type !== 'ExpressionStatement' || !isCallExpression(statement.expression)) {
        return source.text.slice(start, end);
    }
    const target = getLastOrThrow(statement.expression.arguments.slice(0, 1));
    const [ from, to ] = expectNodeRange(target);
    return source.text.slice(start, from) + JSON.stringify(title) + source.text.slice(to, end);
}

function makeMovedText(source: Readonly<SourceCode>, statement: Rule.Node, title: string | null): string {
    const [ start, trailingEnd ] = getStatementWithComments(source, statement);
    const [ , end ] = expectNodeRange(statement);
    const terminator = source.getLastToken(statement)?.value === ';' ? '' : ';';
    const trailing = source.text.slice(end, trailingEnd);
    return renameTitle(source, statement, title, [ start, end ]) + terminator + trailing +
        getTrailingLineBreak(source, statement, trailingEnd);
}

export function suggestMovingStatement(
    source: Readonly<SourceCode>,
    statement: Rule.Node,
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
                fixer.removeRange(removeRange),
                fixer.insertTextAfterRange([ insertAfter, insertAfter ], `\n${moved}`)
            ];
        }
    } ];
}
