import { isArrowToken } from '@eslint-community/eslint-utils';
import type { AST, Rule, SourceCode } from 'eslint';
import { expectNodeRange } from '../ast/node-location.ts';
import { type AnyFunction, getParentNode, type ReturnStatement } from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { expectReturnedExpression } from '../ast/return-statement.ts';
import type { TraversableNode } from '../ast/visit-child-nodes.ts';
import { getLastOrThrow } from '../list.ts';

type ReturnEdit = Readonly<Rule.Fix>;

const asyncFunctionKeywordCount = 2;
const declarationKeywords: ReadonlySet<string> = new Set([ 'class', 'function' ]);
const blockOrContinuationStarts: ReadonlySet<string> = new Set([ '(', '[', '{' ]);
const continuationTokenTypes: ReadonlySet<string> = new Set([ 'RegularExpression', 'Template' ]);

function startsLikeDeclaration(source: Readonly<SourceCode>, precedingToken: Readonly<AST.Token>): boolean {
    return source.getTokensAfter(precedingToken, asyncFunctionKeywordCount).some(function (token) {
        return declarationKeywords.has(token.value);
    });
}

function startsLikeBlockOrContinuation(source: Readonly<SourceCode>, precedingToken: Readonly<AST.Token>): boolean {
    const { type, value } = getLastOrThrow(source.getTokensAfter(precedingToken, 1));
    return continuationTokenTypes.has(type) || blockOrContinuationStarts.has(value);
}

function dropReturnToken(source: Readonly<SourceCode>, keyword: Readonly<AST.Token>): ReturnEdit | null {
    if (startsLikeBlockOrContinuation(source, keyword) || startsLikeDeclaration(source, keyword)) {
        return null;
    }
    const [ start, end ] = keyword.range;
    const spaces = source.text.slice(end).search(/[^ \t]/u);
    return { range: [ start, end + spaces ], text: '' };
}

function shouldAddAwait(awaitsResult: boolean, expression: Readonly<TraversableNode>): boolean {
    return awaitsResult && expression.type !== 'AwaitExpression';
}

function isFinalStatement(
    sourceCode: Readonly<SourceCode>,
    callback: Readonly<AnyFunction>,
    statement: Readonly<ReturnStatement>
): boolean {
    return Object.is(sourceCode.getTokenAfter(statement), sourceCode.getLastToken(callback.body));
}

const loopTypes: ReadonlySet<string> = new Set([
    'ForInStatement',
    'ForOfStatement',
    'ForStatement',
    'WhileStatement'
]);

function isInsideLoop(callback: Readonly<AnyFunction>, node: Readonly<Rule.Node>): boolean {
    const parent = getParentNode(node);
    return !Object.is(parent, callback.body) && (loopTypes.has(parent.type) || isInsideLoop(callback, parent));
}

function replaceFinalReturn(
    sourceCode: Readonly<SourceCode>,
    statement: Readonly<ReturnStatement>,
    awaitsResult: boolean
): ReturnEdit | null {
    const keyword = getLastOrThrow(sourceCode.getFirstTokens(asRuleNode(statement), 1));
    return shouldAddAwait(awaitsResult, expectReturnedExpression(statement))
        ? { range: keyword.range, text: 'await' }
        : dropReturnToken(sourceCode, keyword);
}

function expandArrowBody(
    sourceCode: Readonly<SourceCode>,
    callback: Readonly<AnyFunction>,
    awaitsResult: boolean
): ReturnEdit | null {
    const arrow = getLastOrThrow(sourceCode.getTokensBefore(asRuleNode(callback.body), {
        filter: isArrowToken,
        count: 1
    }));
    const addsAwait = shouldAddAwait(awaitsResult, callback.body);
    if (!addsAwait && startsLikeDeclaration(sourceCode, arrow)) {
        return null;
    }
    const first = getLastOrThrow(sourceCode.getTokensAfter(arrow, 1));
    const [ , end ] = expectNodeRange(callback);
    const body = sourceCode.text.slice(first.range[0], end);
    const trivia = sourceCode.text.slice(arrow.range[1], first.range[0]);
    const prefix = addsAwait ? 'await ' : '';
    return {
        range: [ arrow.range[1], end ],
        text: ` {${trivia === '' ? ' ' : trivia}${prefix}${body}; }`
    };
}

export function prepareReturnEdit(
    sourceCode: Readonly<SourceCode>,
    callback: Readonly<AnyFunction>,
    statement: Readonly<ReturnStatement> | null,
    awaitsResult: boolean
): ReturnEdit | null {
    if (Object.getOwnPropertyDescriptor(callback, 'returnType')?.value !== undefined) {
        return null;
    }

    if (statement === null) {
        return expandArrowBody(sourceCode, callback, awaitsResult);
    }

    return isFinalStatement(sourceCode, callback, statement) && !isInsideLoop(callback, asRuleNode(statement))
        ? replaceFinalReturn(sourceCode, statement, awaitsResult)
        : null;
}
