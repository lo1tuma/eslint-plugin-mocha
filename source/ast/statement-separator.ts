import type { AST, Rule, SourceCode } from 'eslint';

const continuingStart = /^[(+\-/[`]/u;
const statementBoundaries: ReadonlySet<string> = new Set([ ';', '{' ]);

export function endsWithSemicolon(source: Readonly<SourceCode>, statement: Rule.Node): boolean {
    return source.getText(statement).endsWith(';');
}

export function continuesPreviousStatement(token: Readonly<AST.Token> | null): boolean {
    return token !== null && continuingStart.test(token.value);
}

export function getSeparatorAfterRemoval(source: Readonly<SourceCode>, statement: Rule.Node): string {
    const previous = source.getTokenBefore(statement);
    const isSeparated = previous === null || statementBoundaries.has(previous.value);
    return !isSeparated && continuesPreviousStatement(source.getTokenAfter(statement)) ? ';' : '';
}
