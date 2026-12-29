import assert from 'node:assert';
import type { Rule } from 'eslint';
import { suite, test } from 'mocha';
import { isTryStatement } from './try-statement.ts';

suite('try statement', function () {
    test('isTryStatement() rejects other statements', function () {
        const returnStatement = { type: 'ReturnStatement' } as unknown as Rule.Node;

        assert.strictEqual(isTryStatement(returnStatement), false);
    });
});
