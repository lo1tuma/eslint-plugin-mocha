import assert from 'node:assert';
import type { Scope } from 'eslint';
import { suite, test } from 'mocha';
import { expectUpperScope } from './scope.ts';

function asScope(scope: Readonly<Record<string, unknown>>): Scope.Scope {
    return scope as unknown as Scope.Scope;
}

suite('scope', function () {
    test('expectUpperScope() returns the enclosing scope', function () {
        const upper = asScope({ type: 'global', upper: null });

        assert.strictEqual(expectUpperScope(asScope({ type: 'function', upper })), upper);
    });

    test('expectUpperScope() throws for the outermost scope', function () {
        assert.throws(function () {
            expectUpperScope(asScope({ type: 'global', upper: null }));
        }, { name: 'TypeError', message: 'Expected global scope to have an upper scope.' });
    });
});
