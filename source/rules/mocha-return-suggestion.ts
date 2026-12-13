import { isArrowToken } from '@eslint-community/eslint-utils';
import type { AST, Rule, SourceCode } from 'eslint';
import { expectNodeRange } from '../ast/node-location.ts';
import type { AnyFunction, ReturnStatement } from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { getLastOrThrow } from '../list.ts';

type ReturnEdit = Readonly<Rule.Fix>;
type Completion = 'await' | 'callback';

function dropReturnToken(source: Readonly<SourceCode>, keyword: Readonly<AST.Token>): ReturnEdit | null {
    if (source.getTokenAfter(keyword)?.value === '(') {
        return null;
    }
    const [ start, end ] = keyword.range;
    const suffix = source.text.slice(end);
    const spaces = suffix.length - suffix.replace(/^[ \t]*/u, '').length;
    return { range: [ start, end + spaces ], text: '' };
}

function shouldAddAwait(
    completion: Completion,
    expression: { readonly type: string; } | null | undefined
): boolean {
    return completion === 'await' && expression?.type !== 'AwaitExpression';
}

function replaceFinalReturn(
    sourceCode: Readonly<SourceCode>,
    statement: Readonly<ReturnStatement>,
    completion: Completion
): ReturnEdit | null {
    const keyword = getLastOrThrow(sourceCode.getFirstTokens(asRuleNode(statement), 1));
    return shouldAddAwait(completion, statement.argument)
        ? { range: keyword.range, text: 'await' }
        : dropReturnToken(sourceCode, keyword);
}

function expandArrowBody(
    sourceCode: Readonly<SourceCode>,
    callback: Readonly<AnyFunction>,
    completion: Completion
): ReturnEdit | null {
    const arrow = getLastOrThrow(sourceCode.getTokensBefore(asRuleNode(callback.body), {
        filter: isArrowToken,
        count: 1
    }));
    const first = getLastOrThrow(sourceCode.getTokensAfter(arrow, 1));
    const [ , end ] = expectNodeRange(callback);
    const body = sourceCode.text.slice(first.range[0], end);
    const trivia = sourceCode.text.slice(arrow.range[1], first.range[0]);
    const prefix = shouldAddAwait(completion, callback.body) ? 'await ' : '';
    return {
        range: [ arrow.range[1], end ],
        text: ` {${trivia === '' ? ' ' : trivia}${prefix}${body}; }`
    };
}

export function prepareReturnEdit(
    sourceCode: Readonly<SourceCode>,
    callback: Readonly<AnyFunction>,
    statement: Readonly<ReturnStatement> | null,
    completion: Completion
): ReturnEdit | null {
    if (Object.getOwnPropertyDescriptor(callback, 'returnType')?.value !== undefined) {
        return null;
    }

    if (statement === null) {
        return expandArrowBody(sourceCode, callback, completion);
    }

    return callback.body.type === 'BlockStatement' && callback.body.body.at(-1) === statement
        ? replaceFinalReturn(sourceCode, statement, completion)
        : null;
}
