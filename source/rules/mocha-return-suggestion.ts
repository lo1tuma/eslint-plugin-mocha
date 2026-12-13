import { isArrowToken } from '@eslint-community/eslint-utils';
import type { Rule, SourceCode } from 'eslint';
import { expectNodeRange } from '../ast/node-location.ts';
import type { AnyFunction, ReturnStatement } from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';

type ReturnEdit = Readonly<Rule.Fix>;
type Completion = 'await' | 'callback';

function replaceFinalReturn(
    sourceCode: Readonly<SourceCode>,
    statement: Readonly<ReturnStatement>,
    completion: Completion
): ReturnEdit | null {
    const keyword = sourceCode.getFirstToken(asRuleNode(statement));
    if (keyword === null) {
        return null;
    }

    if (completion === 'await' && statement.argument?.type !== 'AwaitExpression') {
        return { range: keyword.range, text: 'await' };
    }

    const firstArgument = sourceCode.getTokenAfter(keyword);
    if (firstArgument?.value === '(') {
        return null;
    }

    const [ start, end ] = keyword.range;
    const spaces = /^[ \t]*/u.exec(sourceCode.text.slice(end))?.[0] ?? '';
    return { range: [ start, end + spaces.length ], text: '' };
}

function expandArrowBody(
    sourceCode: Readonly<SourceCode>,
    callback: Readonly<AnyFunction>,
    completion: Completion
): ReturnEdit | null {
    const arrow = sourceCode.getTokenBefore(asRuleNode(callback.body), { filter: isArrowToken });
    if (arrow === null) {
        return null;
    }

    const first = sourceCode.getTokenAfter(arrow);
    if (first === null) {
        return null;
    }

    const [ , end ] = expectNodeRange(callback);
    const body = sourceCode.text.slice(first.range[0], end);
    const trivia = sourceCode.text.slice(arrow.range[1], first.range[0]);
    const prefix = completion === 'await' && callback.body.type !== 'AwaitExpression' ? 'await ' : '';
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
    if (
        Object.hasOwn(callback, 'returnType') &&
        Object.getOwnPropertyDescriptor(callback, 'returnType')?.value !== undefined
    ) {
        return null;
    }

    if (statement === null) {
        return expandArrowBody(sourceCode, callback, completion);
    }

    return callback.body.type === 'BlockStatement' && callback.body.body.at(-1) === statement
        ? replaceFinalReturn(sourceCode, statement, completion)
        : null;
}
