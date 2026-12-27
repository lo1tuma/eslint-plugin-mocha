import type { Rule, SourceCode } from 'eslint';
import type { Except } from 'type-fest';
import { hasProperty, isRecord } from '../record.ts';
import { isFunction } from './node-types.ts';

export type TraversableNode = Except<Rule.Node, 'parent'>;

function isNode(value: unknown): value is TraversableNode {
    return isRecord(value) && hasProperty(value, 'type');
}

function visitNodes(value: unknown, visitor: (childNode: TraversableNode) => void): void {
    if (Array.isArray(value)) {
        value.forEach(function (item) {
            if (isNode(item)) {
                visitor(item);
            }
        });
    } else if (isNode(value)) {
        visitor(value);
    }
}

export function visitChildNodes(
    sourceCode: Readonly<SourceCode>,
    node: TraversableNode,
    visitor: (childNode: TraversableNode) => void
): void {
    const visitorKeys = sourceCode.visitorKeys[node.type];

    if (visitorKeys === undefined || !isRecord(node)) {
        return;
    }

    const record: Record<string, unknown> = node;
    for (const key of visitorKeys) {
        if (hasProperty(record, key)) {
            visitNodes(record[key], visitor);
        }
    }
}

export function visitWithoutNestedFunctions(
    sourceCode: Readonly<SourceCode>,
    node: TraversableNode,
    visitor: (childNode: TraversableNode) => void
): void {
    function visit(current: TraversableNode): void {
        visitor(current);
        if (!isFunction(current)) {
            visitChildNodes(sourceCode, current, visit);
        }
    }

    visit(node);
}
