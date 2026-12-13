import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, SourceCode } from 'eslint';
import { expectNodeRange } from '../ast/node-location.ts';
import { getParentNode } from '../ast/node-types.ts';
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

function hasStaticRegistrationArguments(node: Extract<Rule.Node, { type: 'CallExpression'; }>): boolean {
    const callback = node.arguments.at(-1);
    if (callback?.type !== 'ArrowFunctionExpression' && callback?.type !== 'FunctionExpression') {
        return false;
    }

    if (node.arguments.length === 1) {
        return node.callee.type === 'Identifier' && hookNames.has(node.callee.name);
    }

    const [ title ] = node.arguments;
    return node.arguments.length === 2 && title?.type === 'Literal' && typeof title.value === 'string';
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

function getSuiteConstructor(sourceCode: Readonly<SourceCode>, first: Rule.Node, interfaceName: string): string | null {
    const scope = sourceCode.getScope(first);
    if (interfaceName !== 'require') {
        const name = interfaceName === 'TDD' ? 'suite' : 'describe';
        return (findVariable(scope, name)?.defs.length ?? 0) === 0 ? name : null;
    }

    for (const statement of sourceCode.ast.body) {
        if (statement.type !== 'ImportDeclaration' || statement.source.value !== 'mocha') {
            continue;
        }

        for (const specifier of statement.specifiers) {
            if (
                specifier.type === 'ImportSpecifier' && specifier.imported.type === 'Identifier' &&
                (specifier.imported.name === 'describe' || specifier.imported.name === 'suite') &&
                findVariable(scope, specifier.local.name)?.defs.some(function (definition) {
                    return definition.node === specifier;
                })
            ) {
                return specifier.local.name;
            }
        }
    }

    return null;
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
    const trailing = sourceCode
        .getCommentsAfter(statement)
        .filter(function (comment) {
            return comment.loc?.start.line === statement.loc?.end.line;
        })
        .at(-1);
    return [ leading?.range?.[0] ?? start, trailing?.range?.[1] ?? end ];
}

export function suggestWrappingStatements(
    sourceCode: Readonly<SourceCode>,
    statements: readonly Rule.Node[],
    interfaceName: string,
    title: string,
    desc: string
): NonNullable<Rule.ReportDescriptor['suggest']> {
    const first = statements[0];
    const last = statements.at(-1);
    if (first === undefined || last === undefined) {
        return [];
    }

    const suiteConstructor = getSuiteConstructor(sourceCode, first, interfaceName);
    if (suiteConstructor === null) {
        return [];
    }

    const parent = getParentNode(first);
    if (parent.type !== 'Program' && parent.type !== 'BlockStatement') {
        return [];
    }

    const start = parent.body.findIndex(function (member) {
        return Object.is(member, first);
    });
    if (
        start === -1 || statements.some(function (statement, index) {
            return parent.body[start + index] !== statement;
        })
    ) {
        return [];
    }

    const [ from ] = getStatementWithComments(sourceCode, first);
    const [ , to ] = getStatementWithComments(sourceCode, last);
    const body = sourceCode.text.slice(from, to);
    let suiteTitle = title;
    for (
        let suffix = 2;
        sourceCode.text.includes(JSON.stringify(suiteTitle)) ||
        sourceCode.text.includes(`'${suiteTitle}'`);
        suffix += 1
    ) {
        suiteTitle = `${title} ${String(suffix)}`;
    }

    return [ {
        desc,
        fix(fixer) {
            return fixer.replaceTextRange(
                [ from, to ],
                `${suiteConstructor}(${JSON.stringify(suiteTitle)}, function () {\n${body}\n});`
            );
        }
    } ];
}

export function suggestMovingStatement(
    sourceCode: Readonly<SourceCode>,
    statement: Rule.Node,
    after: Rule.Node,
    desc: string,
    title: string | null
): NonNullable<Rule.ReportDescriptor['suggest']> {
    const range = expectNodeRange(statement);
    const references = getReferencesInRange(sourceCode, range);
    const crossesBinding = references.some(function (reference) {
        if (reference.identifier.name === 'eval') {
            return true;
        }

        const movesWithStatement = reference.resolved?.defs.some(function (definition) {
            return isWithinRange(definition.name, range);
        }) === true;
        return !movesWithStatement && !retainsReferenceBinding(sourceCode, reference, after);
    });
    if (crossesBinding) {
        return [];
    }

    const [ moveStart, moveEnd ] = getStatementWithComments(sourceCode, statement);
    const [ , insertAfter ] = getStatementWithComments(sourceCode, after);
    const target = statement.type === 'ExpressionStatement' && statement.expression.type === 'CallExpression'
        ? statement.expression.arguments[0]
        : undefined;
    const [ , end ] = expectNodeRange(statement);
    const source = title === null || target === undefined
        ? sourceCode.text.slice(moveStart, end)
        : sourceCode.text.slice(moveStart, expectNodeRange(target)[0]) + JSON.stringify(title) +
            sourceCode.text.slice(expectNodeRange(target)[1], end);
    const terminator = sourceCode.getLastToken(statement)?.value === ';' ? '' : ';';
    const trailing = sourceCode.text.slice(end, moveEnd);

    return [ {
        desc,
        fix(fixer) {
            return [
                fixer.removeRange([ moveStart, moveEnd ]),
                fixer.insertTextAfterRange([ insertAfter, insertAfter ], `\n${source}${terminator}${trailing}`)
            ];
        }
    } ];
}
