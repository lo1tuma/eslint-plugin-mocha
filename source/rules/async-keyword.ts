import type { Rule, SourceCode } from 'eslint';
import { getLastOrThrow } from '../list.ts';
import { expectNodeRange } from '../ast/node-location.ts';
import {
    type AnyFunction,
    isArrowFunctionExpression,
    isForOfStatement,
    isVariableDeclaration
} from '../ast/node-types.ts';
import { type TraversableNode, visitWithoutNestedFunctions } from '../ast/visit-child-nodes.ts';

function requiresAsync(node: Readonly<TraversableNode>): boolean {
    return node.type === 'AwaitExpression' ||
        isForOfStatement(node) && node.await ||
        isVariableDeclaration(node) && node.kind === 'await using';
}

function hasAsyncSyntax(sourceCode: Readonly<SourceCode>, callback: Readonly<AnyFunction>): boolean {
    const syntax: TraversableNode[] = [];
    visitWithoutNestedFunctions(sourceCode, callback.body, function (node) {
        if (requiresAsync(node)) {
            syntax.push(node);
        }
    });
    return syntax.length > 0;
}

function mustRetainAsync(sourceCode: Readonly<SourceCode>, callback: Readonly<AnyFunction>): boolean {
    const hasReturnType = Object.getOwnPropertyDescriptor(callback, 'returnType')?.value !== undefined;
    const isGenerator = !isArrowFunctionExpression(callback) && callback.generator === true;
    return hasReturnType || isGenerator || hasAsyncSyntax(sourceCode, callback);
}

export function removeAsyncKeyword(
    sourceCode: Readonly<SourceCode>,
    fixer: Rule.RuleFixer,
    callback: Readonly<AnyFunction>
): Rule.Fix | null {
    if (mustRetainAsync(sourceCode, callback)) {
        return null;
    }

    const [ start ] = expectNodeRange(callback);
    const asyncHeadTokens = 2;
    const afterAsync = getLastOrThrow(
        sourceCode.getFirstTokens(callback, { count: asyncHeadTokens, includeComments: true })
    );
    return fixer.removeRange([ start, expectNodeRange(afterAsync)[0] ]);
}
