import assert from 'node:assert';
import { Linter, type SourceCode } from 'eslint';
import { suite, test } from 'mocha';
import { splitReturnValues } from './return-values.ts';
import { asRuleNode } from './rule-node.ts';
import type { TraversableNode } from './visit-child-nodes.ts';

type ReturnValueTexts = { readonly returned: readonly string[]; readonly discarded: readonly string[]; };

function readTexts(sourceCode: Readonly<SourceCode>, nodes: readonly TraversableNode[]): readonly string[] {
    return nodes.map(function (node) {
        return sourceCode.getText(asRuleNode(node));
    });
}

function splitSource(expression: string): ReturnValueTexts {
    const linter = new Linter();
    linter.verify(expression, {});
    const sourceCode = linter.getSourceCode();
    const [ statement ] = sourceCode.ast.body;
    assert.strictEqual(statement?.type, 'ExpressionStatement');
    const { returned, discarded } = splitReturnValues(statement.expression);

    return { returned: readTexts(sourceCode, returned), discarded: readTexts(sourceCode, discarded) };
}

suite('return values', function () {
    const cases = [
        { name: 'a plain value', source: 'value', returned: [ 'value' ], discarded: [] },
        { name: 'both operands of a logical expression', source: 'a && b', returned: [ 'a', 'b' ], discarded: [] },
        { name: 'both branches of a condition', source: 'test ? a : b', returned: [ 'a', 'b' ], discarded: [ 'test' ] },
        { name: 'the last value of a sequence', source: 'a, b, c', returned: [ 'c' ], discarded: [ 'a', 'b' ] },
        {
            name: 'sequences in both branches of a condition',
            source: 'test ? (a, b) : (c, d)',
            returned: [ 'b', 'd' ],
            discarded: [ 'test', 'a', 'c' ]
        },
        { name: 'an assigned value', source: 'target = value', returned: [ 'value' ], discarded: [] },
        { name: 'a compound assignment', source: 'target += value', returned: [ 'target += value' ], discarded: [] }
    ];

    for (const { name, source, returned, discarded } of cases) {
        test(`splitReturnValues() splits ${name}`, function () {
            assert.deepStrictEqual(splitSource(source), { returned, discarded });
        });
    }
});
