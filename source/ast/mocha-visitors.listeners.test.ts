import assert from 'node:assert';
import { Linter, type Rule } from 'eslint';
import { suite, test } from 'mocha';
import { createMochaVisitors } from './mocha-visitors.ts';

type MochaVisitors = Parameters<typeof createMochaVisitors>[1];

function lintWith(code: string, create: Rule.RuleModule['create']): void {
    const linter = new Linter();
    const messages = linter.verify(code, {
        plugins: { 'test-plugin': { rules: { 'test-rule': { create } } } },
        languageOptions: { sourceType: 'script' },
        rules: { 'test-plugin/test-rule': 'error' }
    });

    assert.deepStrictEqual(messages, []);
}

function getListenerNames(visitors: MochaVisitors): readonly string[] {
    let listenerNames: readonly string[] = [];

    lintWith('', function (context) {
        const listeners = createMochaVisitors(context, visitors);
        listenerNames = Object.keys(listeners);
        return listeners;
    });

    return listenerNames;
}

function visit(): void {
    return undefined;
}

suite('createMochaVisitors()', function () {
    suite('listener registration', function () {
        test('registers only the generic listener when no Mocha visitor exists', function () {
            assert.deepStrictEqual(getListenerNames({ Program: visit }), [ 'Program' ]);
        });

        test('registers a call listener for a Mocha entity visitor', function () {
            assert.deepStrictEqual(getListenerNames({ suite: visit }), [ 'CallExpression' ]);
        });

        test('registers a call exit listener for a Mocha entity exit visitor', function () {
            assert.deepStrictEqual(getListenerNames({ 'suite:exit': visit }), [ 'CallExpression:exit' ]);
        });

        test('registers a call listener for a non-Mocha call visitor', function () {
            assert.deepStrictEqual(getListenerNames({ nonMochaCallExpression: visit }), [ 'CallExpression' ]);
        });

        test('registers a member listener for a non-Mocha member visitor', function () {
            assert.deepStrictEqual(getListenerNames({ nonMochaMemberExpression: visit }), [ 'MemberExpression' ]);
        });

        test('registers a function listener for a Mocha function visitor', function () {
            assert.deepStrictEqual(getListenerNames({ mochaFunctionExpression: visit }), [ 'FunctionExpression' ]);
        });
    });

    suite('single visitors', function () {
        test('skips Mocha calls when only non-Mocha calls are visited', function () {
            const visited: string[] = [];

            lintWith('it("works"); other();', function (context) {
                return createMochaVisitors(context, {
                    nonMochaCallExpression({ callee }) {
                        visited.push(context.sourceCode.getText(callee));
                    }
                });
            });

            assert.deepStrictEqual(visited, [ 'other' ]);
        });

        test('skips other functions when only Mocha callbacks are visited', function () {
            const visited: string[] = [];

            lintWith('it("works", function () { return 1; }); run(function () { return 2; });', function (context) {
                return createMochaVisitors(context, {
                    mochaFunctionExpression({ body }) {
                        visited.push(context.sourceCode.getText(body));
                    }
                });
            });

            assert.deepStrictEqual(visited, [ '{ return 1; }' ]);
        });
    });

    suite('combination with generic listeners', function () {
        test('visits Mocha suites before every exited call', function () {
            const visited: string[] = [];

            lintWith('describe(); other();', function (context) {
                return createMochaVisitors(context, {
                    'suite:exit'({ name }) {
                        visited.push(name);
                    },
                    'CallExpression:exit'({ callee }) {
                        visited.push(context.sourceCode.getText(callee));
                    }
                });
            });

            assert.deepStrictEqual(visited, [ 'describe()', 'describe', 'other' ]);
        });

        test('visits non-Mocha members before every member', function () {
            const visited: string[] = [];

            lintWith('it.only(); foo.bar();', function (context) {
                return createMochaVisitors(context, {
                    nonMochaMemberExpression(node) {
                        visited.push(`nonMocha:${context.sourceCode.getText(node)}`);
                    },
                    MemberExpression(node) {
                        visited.push(context.sourceCode.getText(node));
                    }
                });
            });

            assert.deepStrictEqual(visited, [ 'it.only', 'nonMocha:foo.bar', 'foo.bar' ]);
        });

        test('visits Mocha callbacks before every function', function () {
            const visited: string[] = [];

            lintWith('it("works", function () { return 1; }); run(function () { return 2; });', function (context) {
                return createMochaVisitors(context, {
                    mochaFunctionExpression({ body }) {
                        visited.push(`mocha:${context.sourceCode.getText(body)}`);
                    },
                    FunctionExpression({ body }) {
                        visited.push(context.sourceCode.getText(body));
                    }
                });
            });

            assert.deepStrictEqual(visited, [ 'mocha:{ return 1; }', '{ return 1; }', '{ return 2; }' ]);
        });
    });
});
