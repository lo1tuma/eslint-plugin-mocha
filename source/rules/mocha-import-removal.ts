import type { AST, Rule, SourceCode } from 'eslint';
import type { ImportDeclaration } from 'estree';
import { expectNodeLocation, expectNodeRange } from '../ast/node-location.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { getSeparatorAfterRemoval } from '../ast/statement-separator.ts';
import { getLastOrThrow } from '../list.ts';

export type ImportDeclarationNode = Readonly<ImportDeclaration>;
export type ImportDeclarationSpecifier = Readonly<ImportDeclarationNode['specifiers'][number]>;

function removeFullImportDeclaration(
    fixer: Rule.RuleFixer,
    sourceCode: Readonly<SourceCode>,
    importDeclaration: Readonly<ImportDeclarationNode>
): Readonly<Rule.Fix | null> {
    const range = expectNodeRange(importDeclaration);
    const trailingSource = sourceCode.text.slice(range[1]);
    const nextTokenOffset = trailingSource.search(/\S/u);
    const nextRangeStart = range[1] + Math.max(nextTokenOffset, 0);

    return fixer.replaceTextRange(
        [ range[0], nextRangeStart ],
        getSeparatorAfterRemoval(sourceCode, asRuleNode(importDeclaration))
    );
}

function hasTrailingComment(source: Readonly<SourceCode>, declaration: Readonly<ImportDeclarationNode>): boolean {
    const { line } = expectNodeLocation(declaration).end;
    return source.getCommentsAfter(asRuleNode(declaration)).some(function (comment) {
        return expectNodeLocation(comment).start.line === line;
    });
}

type SpecifierRemoval = {
    readonly specifiers: readonly ImportDeclarationSpecifier[];
    readonly removed: ReadonlySet<ImportDeclarationSpecifier>;
};

function getSpecifierRange(specifiers: readonly ImportDeclarationSpecifier[], index: number): AST.Range {
    return expectNodeRange(getLastOrThrow(specifiers.slice(0, index + 1)));
}

function isFollowedByRetainedSpecifier(removal: SpecifierRemoval, index: number): boolean {
    return removal.specifiers.slice(index).some(function (specifier) {
        return !removal.removed.has(specifier);
    });
}

function getRemovalRange(removal: SpecifierRemoval, index: number): AST.Range {
    const [ start, end ] = getSpecifierRange(removal.specifiers, index);
    if (isFollowedByRetainedSpecifier(removal, index)) {
        const [ nextStart ] = getSpecifierRange(removal.specifiers, index + 1);
        return [ start, nextStart ];
    }
    const [ , previousEnd ] = getSpecifierRange(removal.specifiers, index - 1);
    return [ previousEnd, end ];
}

export function removeImportSpecifiers(
    fixer: Rule.RuleFixer,
    sourceCode: Readonly<SourceCode>,
    declaration: Readonly<ImportDeclarationNode>,
    removed: ReadonlySet<ImportDeclarationSpecifier>
): Rule.Fix | Rule.Fix[] | null {
    if (sourceCode.getCommentsInside(asRuleNode(declaration)).length > 0) {
        return null;
    }
    if (declaration.specifiers.length === removed.size) {
        return hasTrailingComment(sourceCode, declaration)
            ? null
            : removeFullImportDeclaration(fixer, sourceCode, declaration);
    }

    return declaration.specifiers.flatMap(function (specifier, index) {
        const removal = { specifiers: declaration.specifiers, removed };
        return removed.has(specifier) ? [ fixer.removeRange(getRemovalRange(removal, index)) ] : [];
    });
}
