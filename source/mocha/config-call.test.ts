import assert from 'node:assert';
import { Linter, type Rule, type SourceCode } from 'eslint';
import { suite, test } from 'mocha';
import type { TraversableNode } from '../ast/visit-child-nodes.ts';
import {
    getStaticNumericConfigValue,
    isDisabledTimeoutValue,
    isSuiteConfigCall,
    visitMochaContextConfigCalls
} from './config-call.ts';

type ReadExpressionResult = {
    readonly sourceCode: Readonly<SourceCode>;
    readonly expression: Readonly<Rule.Node>;
};

function readExpression(
    code: string
): ReadExpressionResult {
    const linter = new Linter();
    let result: ReadExpressionResult | null = null;

    const testRule: Rule.RuleModule = {
        create(ruleContext) {
            return {
                Program() {
                    const expressionStatement = ruleContext.sourceCode.ast.body.at(-1);
                    assert.notStrictEqual(expressionStatement, undefined);
                    assert.strictEqual(expressionStatement?.type, 'ExpressionStatement');

                    result = {
                        sourceCode: ruleContext.sourceCode,
                        expression: expressionStatement.expression as unknown as Readonly<Rule.Node>
                    };
                }
            };
        }
    };

    const messages = linter.verify(code, {
        plugins: { 'test-plugin': { rules: { 'test-rule': testRule } } },
        languageOptions: { ecmaVersion: 2020, sourceType: 'script' },
        rules: { 'test-plugin/test-rule': 'error' }
    });
    assert.deepStrictEqual(messages, []);
    assert.notStrictEqual(result, null);

    return result as unknown as {
        readonly sourceCode: Readonly<SourceCode>;
        readonly expression: Readonly<Rule.Node>;
    };
}

function asTraversableNode(node: Readonly<Rule.Node>): Readonly<TraversableNode> {
    return node;
}

suite('config call helpers', function () {
    test('isSuiteConfigCall() detects this-bound config calls', function () {
        const fixtures = [
            { code: 'this.timeout(5000);', expected: true },
            { code: 'this["timeout"](5000);', expected: true },
            { code: 'this.timeout(5000).retries(2);', expected: true },
            { code: 'this.timeout(5000).slow(50).retries(2);', expected: true },
            { code: 'this.timeout().retries(2);', expected: false },
            { code: 'this.custom(5000).retries(2);', expected: false },
            { code: 'timeout(5000).retries(2);', expected: false },
            { code: 'runner.timeout(5000).retries(2);', expected: false },
            { code: 'timeout(5000);', expected: false },
            { code: 'it("works", function () {}).timeout(5000);', expected: false },
            { code: 'this[timeout](5000);', expected: false },
            { code: 'this["custom"](5000);', expected: false }
        ];

        for (const fixture of fixtures) {
            const { expression } = readExpression(fixture.code);

            assert.strictEqual(isSuiteConfigCall(asTraversableNode(expression)), fixture.expected);
        }
    });

    test('getStaticNumericConfigValue() resolves static numeric arguments', function () {
        const literalExpression = readExpression('it("works", function () {}).retries(2);');
        const constantExpression = readExpression(
            'const retryCount = 2; it("works", function () {}).retries(retryCount);'
        );

        assert.strictEqual(literalExpression.expression.type, 'CallExpression');
        assert.strictEqual(constantExpression.expression.type, 'CallExpression');

        assert.strictEqual(getStaticNumericConfigValue(literalExpression.expression, literalExpression.sourceCode), 2);
        assert.strictEqual(
            getStaticNumericConfigValue(constantExpression.expression, constantExpression.sourceCode),
            2
        );
    });

    test('getStaticNumericConfigValue() returns null for spread and non-numeric values', function () {
        const spreadExpression = readExpression('it("works", function () {}).timeout(...values);');
        const stringExpression = readExpression('it("works", function () {}).timeout("2s");');
        const infiniteExpression = readExpression('it("works", function () {}).timeout(1 / 0);');

        assert.strictEqual(spreadExpression.expression.type, 'CallExpression');
        assert.strictEqual(stringExpression.expression.type, 'CallExpression');
        assert.strictEqual(infiniteExpression.expression.type, 'CallExpression');

        assert.strictEqual(getStaticNumericConfigValue(spreadExpression.expression, spreadExpression.sourceCode), null);
        assert.strictEqual(getStaticNumericConfigValue(stringExpression.expression, stringExpression.sourceCode), null);
        assert.strictEqual(
            getStaticNumericConfigValue(infiniteExpression.expression, infiniteExpression.sourceCode),
            null
        );
    });

    test('getStaticNumericConfigValue() returns null for non-static identifiers', function () {
        const identifierExpression = readExpression('it("works", function () {}).timeout(value);');

        assert.strictEqual(identifierExpression.expression.type, 'CallExpression');
        assert.strictEqual(
            getStaticNumericConfigValue(identifierExpression.expression, identifierExpression.sourceCode),
            null
        );
    });

    test('isDisabledTimeoutValue() only matches disabled timeout values', function () {
        assert.strictEqual(isDisabledTimeoutValue(1), false);
        assert.strictEqual(isDisabledTimeoutValue(0), true);
        assert.strictEqual(isDisabledTimeoutValue(2_147_483_647), true);
    });

    test('visitMochaContextConfigCalls() skips nested non-arrow functions', function () {
        const { sourceCode, expression } = readExpression(
            'it("works", function () { this.timeout(1000); (() => this.timeout(2000))(); function later() { this.timeout(3000); } });'
        );
        const visitedTimeouts: number[] = [];

        assert.strictEqual(expression.type, 'CallExpression');
        const callbackBody = expression.arguments[1];
        assert.notStrictEqual(callbackBody, undefined);
        assert.notStrictEqual(callbackBody?.type, 'SpreadElement');
        assert.strictEqual(callbackBody?.type, 'FunctionExpression');

        visitMochaContextConfigCalls(sourceCode, callbackBody.body, 'timeout', function (callExpression) {
            const timeoutValue = getStaticNumericConfigValue(callExpression, sourceCode);
            if (timeoutValue === null) {
                throw new Error('Expected static timeout value');
            }

            visitedTimeouts.push(timeoutValue);
        });

        assert.deepStrictEqual(visitedTimeouts, [ 1000, 2000 ]);
    });

    test('visits only the requested config calls when checking the same expression for different methods', function () {
        const { sourceCode, expression } = readExpression('(this.timeout(1000), this.retries(2));');
        const values: (number | null)[] = [];

        function recordValue(callExpression: Parameters<typeof getStaticNumericConfigValue>[0]): void {
            values.push(getStaticNumericConfigValue(callExpression, sourceCode));
        }

        visitMochaContextConfigCalls(sourceCode, expression, 'timeout', recordValue);
        visitMochaContextConfigCalls(sourceCode, expression, 'retries', recordValue);

        assert.deepStrictEqual(values, [ 1000, 2 ]);
    });
});
