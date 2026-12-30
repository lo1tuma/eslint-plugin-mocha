import type { Rule } from 'eslint';
import type { Except } from 'type-fest';
import { type BlockStatement, isIdentifier, isReturnStatement, type ReturnStatement } from './node-types.ts';

export function isExplicitUndefined(
    node: Readonly<Except<Rule.Node, 'parent'>> | undefined
): boolean {
    return node !== undefined && isIdentifier(node) && node.name === 'undefined';
}

export function isReturnOfUndefined(node: Readonly<ReturnStatement>): boolean {
    const { argument } = node;
    const isImplicitUndefined = argument === null;

    return isImplicitUndefined || isExplicitUndefined(argument);
}

export function expectReturnedExpression(
    node: Readonly<ReturnStatement>
): NonNullable<ReturnStatement['argument']> {
    const { argument } = node;

    if (argument === null || argument === undefined) {
        throw new TypeError('Expected return statement with an expression.');
    }

    return argument;
}

export function findReturnStatement(nodes: Readonly<BlockStatement['body']>): Readonly<ReturnStatement | undefined> {
    return nodes.find(isReturnStatement);
}
