import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, Scope, SourceCode } from 'eslint';
import type { ImportDeclaration, Program } from 'estree';
import { expectNodeLocation, expectNodeRange } from '../ast/node-location.ts';
import { getParentNode } from '../ast/node-types.ts';
import type { TraversableNode } from '../ast/visit-child-nodes.ts';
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

function isUntitledHook(node: Extract<Rule.Node, { readonly type: 'CallExpression'; }>): boolean {
    return node.callee.type === 'Identifier' && hookNames.has(node.callee.name);
}

function hasLiteralTitle(node: Extract<Rule.Node, { readonly type: 'CallExpression'; }>): boolean {
    const [ title ] = node.arguments;
    return node.arguments.length === titledCallArity && title?.type === 'Literal' && typeof title.value === 'string';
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
        node.type !== 'CallExpression' || node.optional || node.callee.type !== 'Identifier' ||
        !hasStaticRegistrationArguments(node)
    ) {
        return null;
    }

    const parent = getParentNode(node);
    return parent.type === 'ExpressionStatement' ? parent : null;
}

function isSuiteConstructor(node: Readonly<TraversableNode>): boolean {
    return node.type === 'Identifier' && (node.name === 'describe' || node.name === 'suite');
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
        return comment.loc?.start.line !== before?.loc.end.line;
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
    if (title === null || statement.type !== 'ExpressionStatement' || statement.expression.type !== 'CallExpression') {
        return source.text.slice(start, end);
    }
    const [ target ] = statement.expression.arguments;
    if (target === undefined) {
        return source.text.slice(start, end);
    }

    const [ from, to ] = expectNodeRange(target);
    return source.text.slice(start, from) + JSON.stringify(title) + source.text.slice(to, end);
}

function makeMovedText(source: Readonly<SourceCode>, statement: Rule.Node, title: string | null): string {
    const [ start, trailingEnd ] = getStatementWithComments(source, statement);
    const [ , end ] = expectNodeRange(statement);
    const terminator = source.getLastToken(statement)?.value === ';' ? '' : ';';
    const trailing = source.text.slice(end, trailingEnd);
    return renameTitle(source, statement, title, [ start, end ]) + terminator + trailing;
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
