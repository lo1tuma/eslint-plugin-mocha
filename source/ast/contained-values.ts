import type { TraversableNode } from './visit-child-nodes.ts';

export function getContainedValues(node: Readonly<TraversableNode>): readonly Readonly<TraversableNode>[] {
    if (node.type === 'SpreadElement') {
        return [ node.argument ];
    }
    if (node.type === 'ObjectExpression') {
        return node.properties.map(function (property) {
            return property.type === 'Property' ? property.value : property;
        });
    }
    return node.type === 'ArrayExpression'
        ? node.elements.filter(function (element) {
            return element !== null;
        })
        : [];
}
