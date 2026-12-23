import assert from 'node:assert';
import { type Rule, SourceCode } from 'eslint';
import { suite, test } from 'mocha';
import { cachePerSourceAndSettings } from './per-source-cache.ts';

type ContextParts = Pick<Rule.RuleContext, 'settings' | 'sourceCode'>;

function createSourceCode(): SourceCode {
    return new SourceCode('', {
        type: 'Program',
        sourceType: 'script',
        body: [],
        comments: [],
        tokens: [],
        loc: { start: { line: 1, column: 0 }, end: { line: 1, column: 0 } },
        range: [ 0, 0 ]
    });
}

function createContext(parts: ContextParts): Rule.RuleContext {
    return parts as Rule.RuleContext;
}

function createAnalysis(): Record<string, unknown> {
    return {};
}

suite('cachePerSourceAndSettings()', function () {
    test('returns the same result for the same source code and equal settings', function () {
        const analyze = cachePerSourceAndSettings(createAnalysis);
        const sourceCode = createSourceCode();

        const first = analyze(createContext({ sourceCode, settings: { mocha: { interface: 'TDD' } } }));
        const second = analyze(createContext({ sourceCode, settings: { mocha: { interface: 'TDD' } } }));

        assert.strictEqual(first, second);
    });

    test('analyzes the same source code again for different settings', function () {
        const analyze = cachePerSourceAndSettings(createAnalysis);
        const sourceCode = createSourceCode();

        const first = analyze(createContext({ sourceCode, settings: { mocha: { interface: 'BDD' } } }));
        const second = analyze(createContext({ sourceCode, settings: { mocha: { interface: 'TDD' } } }));

        assert.notStrictEqual(first, second);
    });

    test('analyzes different source code with equal settings', function () {
        const analyze = cachePerSourceAndSettings(createAnalysis);

        const first = analyze(createContext({ sourceCode: createSourceCode(), settings: {} }));
        const second = analyze(createContext({ sourceCode: createSourceCode(), settings: {} }));

        assert.notStrictEqual(first, second);
    });
});
