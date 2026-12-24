import assert from 'node:assert';
import type { Rule } from 'eslint';
import { suite, test } from 'mocha';
import {
    expectCallExpression,
    expectMemberExpression,
    expectVariableDeclaration,
    getParentNode,
    isAssignmentExpression,
    isForOfStatement,
    isLiteral,
    isVariableDeclaration,
    isVariableDeclarator
} from './node-types.ts';

function asNode(node: Readonly<Record<string, unknown>>): Rule.Node {
    return node as unknown as Rule.Node;
}

suite('node types', function () {
    suite('parent node access', function () {
        test('getParentNode() returns the parent node', function () {
            const parent = asNode({ type: 'Program' });
            const node = asNode({ type: 'Identifier', parent });

            assert.strictEqual(getParentNode(node), parent);
        });

        test('getParentNode() throws when the parent is missing', function () {
            const node = asNode({ type: 'Program', parent: null });

            assert.throws(function () {
                getParentNode(node);
            }, { name: 'Error', message: 'Expected node to have a parent.' });
        });
    });

    suite('node type predicates', function () {
        test('isLiteral() rejects non-literal nodes', function () {
            assert.strictEqual(isLiteral(asNode({ type: 'Identifier' })), false);
        });

        test('isVariableDeclarator() rejects other nodes', function () {
            assert.strictEqual(isVariableDeclarator(asNode({ type: 'Identifier' })), false);
        });

        test('isAssignmentExpression() rejects other nodes', function () {
            assert.strictEqual(isAssignmentExpression(asNode({ type: 'Identifier' })), false);
        });

        test('isForOfStatement() rejects other nodes', function () {
            assert.strictEqual(isForOfStatement(asNode({ type: 'ForInStatement' })), false);
        });

        test('isVariableDeclaration() rejects other nodes', function () {
            assert.strictEqual(isVariableDeclaration(asNode({ type: 'VariableDeclarator' })), false);
        });
    });

    suite('expected node types', function () {
        test('expectCallExpression() returns call expression nodes', function () {
            const node = asNode({ type: 'CallExpression', callee: asNode({ type: 'Identifier' }), arguments: [] });

            assert.strictEqual(expectCallExpression(node), node);
        });

        test('expectCallExpression() throws for other node types', function () {
            assert.throws(function () {
                expectCallExpression(asNode({ type: 'Identifier' }));
            }, { name: 'TypeError', message: 'Expected CallExpression node, got Identifier.' });
        });

        test('expectMemberExpression() returns member expression nodes', function () {
            const node = asNode({
                type: 'MemberExpression',
                object: asNode({ type: 'Identifier' }),
                property: asNode({ type: 'Identifier' }),
                computed: false
            });

            assert.strictEqual(expectMemberExpression(node), node);
        });

        test('expectMemberExpression() throws for other node types', function () {
            assert.throws(function () {
                expectMemberExpression(asNode({ type: 'Identifier' }));
            }, { name: 'TypeError', message: 'Expected MemberExpression node, got Identifier.' });
        });

        test('expectVariableDeclaration() returns variable declaration nodes', function () {
            const node = asNode({ type: 'VariableDeclaration', kind: 'const', declarations: [] });

            assert.strictEqual(expectVariableDeclaration(node), node);
        });

        test('expectVariableDeclaration() throws for other node types', function () {
            assert.throws(function () {
                expectVariableDeclaration(asNode({ type: 'Identifier' }));
            }, { name: 'TypeError', message: 'Expected VariableDeclaration node, got Identifier.' });
        });
    });
});
