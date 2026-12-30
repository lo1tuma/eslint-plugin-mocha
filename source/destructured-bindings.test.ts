import assert from 'node:assert';
import type { Rule, SourceCode } from 'eslint';
import { suite, test } from 'mocha';
import { getDestructuringAssignments } from './destructured-bindings.ts';

suite('destructured bindings', function () {
    test('getDestructuringAssignments() finds no assignments in a plain identifier', function () {
        const identifier = { type: 'Identifier', name: 'finish' } as unknown as Rule.Node;

        assert.deepStrictEqual(
            getDestructuringAssignments({} as unknown as SourceCode, identifier, identifier),
            []
        );
    });
});
