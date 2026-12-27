import assert from 'node:assert';
import { suite, test } from 'mocha';
import { isWithinRange } from './scoped-references.ts';

suite('isWithinRange()', function () {
    test('accepts a node that starts where the range starts', function () {
        assert.strictEqual(isWithinRange({ range: [ 5, 8 ] }, [ 5, 10 ]), true);
    });

    test('rejects a node that starts before the range', function () {
        assert.strictEqual(isWithinRange({ range: [ 4, 8 ] }, [ 5, 10 ]), false);
    });

    test('rejects a node that starts where the range ends', function () {
        assert.strictEqual(isWithinRange({ range: [ 10, 12 ] }, [ 5, 10 ]), false);
    });
});
