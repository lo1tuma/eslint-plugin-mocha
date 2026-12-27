import type { AST, SourceCode } from 'eslint';
import type { BlockStatement, SourceLocation } from 'estree';
import { isLiteral } from './node-types.ts';

type RangedNode = {
    readonly range?: Readonly<readonly [number, number]> | null | undefined;
};

type LocatedNode = {
    readonly loc?: AST.SourceLocation | SourceLocation | null | undefined;
};

function getNodeRange(node: Readonly<RangedNode>): AST.Range | null {
    const { range } = node;

    return range === undefined || range === null ? null : [ range[0], range[1] ];
}

export function expectNodeRange(node: Readonly<RangedNode>): AST.Range {
    const range = getNodeRange(node);

    if (range === null) {
        throw new TypeError('Expected node range.');
    }

    return range;
}

function getNodeLocation(node: Readonly<LocatedNode>): AST.SourceLocation | null {
    return node.loc ?? null;
}

export function expectNodeLocation(node: Readonly<LocatedNode>): AST.SourceLocation {
    const location = getNodeLocation(node);

    if (location === null) {
        throw new TypeError('Expected node location.');
    }

    return location;
}

type BodyInsertionPoint = {
    readonly offset: number;
    readonly terminator: string;
};

function isDirective(statement: Readonly<BlockStatement['body'][number]>): boolean {
    return statement.type === 'ExpressionStatement' &&
        isLiteral(statement.expression) &&
        typeof statement.expression.value === 'string' &&
        expectNodeRange(statement)[0] === expectNodeRange(statement.expression)[0];
}

export function getBodyInsertionPoint(
    sourceCode: Readonly<SourceCode>,
    body: Readonly<BlockStatement>
): BodyInsertionPoint {
    const [ start ] = expectNodeRange(body);
    let insertion = { offset: start + 1, terminator: '' };
    for (const statement of body.body) {
        if (!isDirective(statement)) {
            break;
        }
        insertion = {
            offset: expectNodeRange(statement)[1],
            terminator: sourceCode.getText(statement).endsWith(';') ? '' : ';'
        };
    }
    return insertion;
}
