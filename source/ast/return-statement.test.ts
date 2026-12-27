import assert from 'node:assert';
import { suite, test } from 'mocha';
import type { ReturnStatement } from './node-types.ts';
import { expectReturnedExpression } from './return-statement.ts';

function createReturnStatement(properties: Readonly<Record<string, unknown>>): ReturnStatement {
    return { type: 'ReturnStatement', ...properties } as unknown as ReturnStatement;
}

suite('return statement', function () {
    test('expectReturnedExpression() returns the returned expression', function () {
        const argument = { type: 'Identifier', name: 'value' };

        assert.strictEqual(expectReturnedExpression(createReturnStatement({ argument })), argument);
    });

    for (const { name, properties } of [
        { name: 'an empty', properties: { argument: null } },
        { name: 'a missing', properties: {} }
    ]) {
        test(`expectReturnedExpression() throws for ${name} argument`, function () {
            assert.throws(function () {
                expectReturnedExpression(createReturnStatement(properties));
            }, { name: 'TypeError', message: 'Expected return statement with an expression.' });
        });
    }
});
