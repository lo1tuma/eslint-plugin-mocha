import assert from 'node:assert';
import type { Rule } from 'eslint';
import { suite, test } from 'mocha';
import { expectBoundaryNode } from './segment-trace.ts';

const segment = { id: 's1', nextSegments: [], prevSegments: [], reachable: true } as unknown as Rule.CodePathSegment;

suite('segment trace', function () {
    test('expectBoundaryNode() rejects a segment that was not traced', function () {
        assert.throws(function () {
            expectBoundaryNode(new Map(), segment);
        }, new TypeError('Expected segment s1 to be traced.'));
    });
});
