import assert from 'node:assert';
import { suite, test } from 'mocha';
import type { NameDetails } from './name-details.ts';
import { getUniqueBaseNames } from './path.ts';

function nameDetailsWithPath(path: readonly string[]): NameDetails {
    return { path, normalizedPath: path, interface: 'BDD', type: 'suite', modifier: null, config: null };
}

suite('getUniqueBaseNames()', function () {
    test('skips empty paths', function () {
        const baseNames = getUniqueBaseNames([ nameDetailsWithPath([]) ]);

        assert.deepStrictEqual(baseNames, []);
    });

    test('returns the first segment of every path once', function () {
        const baseNames = getUniqueBaseNames([
            nameDetailsWithPath([ 'describe' ]),
            nameDetailsWithPath([ 'describe', 'only' ]),
            nameDetailsWithPath([ 'context', 'skip' ])
        ]);

        assert.deepStrictEqual(baseNames, [ 'describe', 'context' ]);
    });
});
