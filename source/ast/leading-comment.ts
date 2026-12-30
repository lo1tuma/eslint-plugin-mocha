import type { Rule, SourceCode } from 'eslint';
import type { Comment as EstreeComment } from 'estree';
import { expectNodeLocation } from './node-location.ts';

function isAdjacentToComment(comment: Readonly<EstreeComment>, node: Readonly<Rule.Node>): boolean {
    return expectNodeLocation(node).start.line - expectNodeLocation(comment).end.line <= 1;
}

function isStandaloneLeadingComment(sourceCode: Readonly<SourceCode>, comment: Readonly<EstreeComment>): boolean {
    const tokenBeforeComment = sourceCode.getTokenBefore(comment, { includeComments: true });

    return tokenBeforeComment === null ||
        expectNodeLocation(tokenBeforeComment).end.line < expectNodeLocation(comment).start.line;
}

export function hasAdjacentLeadingComment(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<Rule.Node>
): boolean {
    const lastComment = sourceCode.getCommentsBefore(node).at(-1);

    return lastComment !== undefined &&
        isAdjacentToComment(lastComment, node) &&
        isStandaloneLeadingComment(sourceCode, lastComment);
}
