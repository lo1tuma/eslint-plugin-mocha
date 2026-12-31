import type { Rule } from 'eslint';
import type { Except } from 'type-fest';
import { isIdentifier, isLiteral, type ReturnStatement } from './node-types.ts';

export function isExplicitUndefined(
    node: Readonly<Except<Rule.Node, 'parent'>> | undefined
): boolean {
    return node !== undefined && isIdentifier(node) && node.name === 'undefined';
}

export function isNullOrUndefined(node: Readonly<Except<Rule.Node, 'parent'>>): boolean {
    if (node.type === 'UnaryExpression') {
        return node.operator === 'void';
    }

    return isLiteral(node) ? node.raw === 'null' : isExplicitUndefined(node);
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
