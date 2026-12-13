import { isArrowToken } from '@eslint-community/eslint-utils';
import type { AST, Rule, SourceCode } from 'eslint';
import { expectNodeRange } from '../ast/node-location.ts';
import type { AnyFunction, ReturnStatement } from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';

type ReturnEdit = Readonly<Rule.Fix>;
type Completion = 'await' | 'callback';

function dropReturnToken(source: Readonly<SourceCode>, keyword: Readonly<AST.Token>): ReturnEdit | null {
    if (source.getTokenAfter(keyword)?.value === '(') {
        return null;
    }
    const [ start, end ] = keyword.range;
    const spaces = /^[ \t]*/u.exec(source.text.slice(end))?.[0] ?? '';
    return { range: [ start, end + spaces.length ], text: '' };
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
    const keyword = sourceCode.getFirstToken(asRuleNode(statement));
    if (keyword === null) {
        return null;
    }

    return shouldAddAwait(completion, statement.argument)
        ? { range: keyword.range, text: 'await' }
        : dropReturnToken(sourceCode, keyword);
}

function expandArrowBody(
    sourceCode: Readonly<SourceCode>,
    callback: Readonly<AnyFunction>,
    completion: Completion
): ReturnEdit | null {
    const arrow = sourceCode.getTokenBefore(asRuleNode(callback.body), { filter: isArrowToken });
    const first = arrow === null ? null : sourceCode.getTokenAfter(arrow);
    if (arrow === null || first === null) {
        return null;
    }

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
