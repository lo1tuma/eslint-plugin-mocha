import assert from 'node:assert';
import { parseForESLint as parseTypescript } from '@typescript-eslint/parser';
import { Linter, type Rule } from 'eslint';
import { suite, test } from 'mocha';
import { noAsyncInSyncTestsRule } from './no-async-in-sync-tests.ts';

const { pathname: typescriptFilename } = new URL('./no-async-in-sync-tests.fixture.ts', import.meta.url);

function verifyCodeWithParserServices(sourceText: string, parserServices: unknown): readonly Linter.LintMessage[] {
    const linter = new Linter({ configType: 'flat' });

    return linter.verify(sourceText, [ {
        languageOptions: {
            ecmaVersion: 2020,
            sourceType: 'script',
            parser: {
                parseForESLint(code: string, options: Readonly<Record<string, unknown>>) {
                    const parsed = parseTypescript(code, {
                        ...options,
                        comment: true,
                        filePath: typescriptFilename,
                        loc: true,
                        range: true,
                        sourceType: 'script',
                        tokens: true
                    });

                    return {
                        ast: parsed.ast,
                        scopeManager: parsed.scopeManager,
                        services: parserServices
                    };
                }
            }
        },
        plugins: {
            mocha: {
                rules: {
                    'no-async-in-sync-tests': noAsyncInSyncTestsRule
                }
            }
        },
        rules: {
            'mocha/no-async-in-sync-tests': 'error'
        }
    } ]);
}

function verifyWithParserServices(parserServices: unknown): readonly Linter.LintMessage[] {
    return verifyCodeWithParserServices('it("", function () { returnsPromise(); });', parserServices);
}

function readMessageId(message: Readonly<Linter.LintMessage>): string | undefined {
    return message.messageId;
}

function checkerWithAwaitedTypes(awaitedTypes: ReadonlyMap<unknown, unknown>): Record<string, unknown> {
    const checker = {
        getAwaitedType(type: unknown) {
            return awaitedTypes.get(type) ?? type;
        }
    };
    return {
        getTypeChecker() {
            return checker;
        }
    };
}

function registerAwaitedTypeTests(): void {
    test('reads promise-like types from getAwaitedType when the checker has no getPromisedTypeOfPromise', function () {
        const promiseType = { name: 'Promise<void>' };
        const awaitedTypes = new Map<unknown, unknown>([ [ promiseType, { name: 'void' } ] ]);
        const messages = verifyWithParserServices({
            getTypeAtLocation() {
                return promiseType;
            },
            program: checkerWithAwaitedTypes(awaitedTypes)
        });

        assert.strictEqual(messages.length, 1);
        assert.strictEqual(messages[0]?.messageId, 'unexpectedPromiseAsyncOperation');
    });

    test('reads promise-like types that are explicitly not unions', function () {
        const promiseType = {
            isUnion() {
                return false;
            }
        };
        const messages = verifyWithParserServices({
            getTypeAtLocation() {
                return promiseType;
            },
            program: checkerWithAwaitedTypes(new Map<unknown, unknown>([ [ promiseType, { name: 'void' } ] ]))
        });

        assert.deepStrictEqual(messages.map(readMessageId), [ 'unexpectedPromiseAsyncOperation' ]);
    });

    test('does not report types that getAwaitedType returns unchanged', function () {
        const plainType = { name: 'string' };
        const messages = verifyWithParserServices({
            getTypeAtLocation() {
                return plainType;
            },
            program: checkerWithAwaitedTypes(new Map())
        });

        assert.deepStrictEqual(messages, []);
    });

    test('keeps reporting a timer when the returned union may not be a promise', function () {
        const promiseType = { name: 'Promise<void>' };
        const undefinedType = { name: 'undefined' };
        const plainType = { name: 'void' };
        const unionType = {
            name: 'Promise<void> | undefined',
            types: [ promiseType, undefinedType ],
            isUnion() {
                return true;
            }
        };
        const awaitedTypes = new Map<unknown, unknown>([ [ promiseType, plainType ], [ unionType, undefinedType ] ]);
        const source = 'it("", function () { setTimeout(function () {}, 0); return maybeLoad(); });';
        const messages = verifyCodeWithParserServices(source, {
            getTypeAtLocation(node: Readonly<Rule.Node>) {
                const isMaybeLoad = node.type === 'CallExpression' && node.callee.type === 'Identifier' &&
                    node.callee.name === 'maybeLoad';
                return isMaybeLoad ? unionType : plainType;
            },
            program: checkerWithAwaitedTypes(awaitedTypes)
        });

        assert.strictEqual(messages.length, 1);
    });
}

function registerAwaitedUnionTests(): void {
    const awaitedType = { name: 'void' };
    const promiseType = { name: 'Promise<void>' };
    const thenableType = { name: 'PromiseLike<void>' };
    const cases = [
        {
            name: 'reports a discarded union of promise-like types',
            types: [ promiseType, thenableType ],
            reports: [ 'unexpectedPromiseAsyncOperation' ]
        },
        { name: 'ignores a union with no members', types: [], reports: [] },
        { name: 'ignores a union with an unreadable member list', types: undefined, reports: [] }
    ];

    for (const { name, types, reports } of cases) {
        test(name, function () {
            const unionType = {
                types,
                isUnion() {
                    return true;
                }
            };
            const awaitedTypes = new Map<unknown, unknown>([
                [ promiseType, awaitedType ],
                [ thenableType, awaitedType ],
                [ unionType, awaitedType ]
            ]);
            const messages = verifyWithParserServices({
                getTypeAtLocation() {
                    return unionType;
                },
                program: checkerWithAwaitedTypes(awaitedTypes)
            });

            assert.deepStrictEqual(messages.map(readMessageId), reports);
        });
    }
}

function readCalledName(node: Readonly<Rule.Node>): string | undefined {
    return node.type === 'CallExpression' && node.callee.type === 'Identifier' ? node.callee.name : undefined;
}

function servicesWithPromises(isPromise: (node: Readonly<Rule.Node>) => boolean): Record<string, unknown> {
    const checker = {
        getPromisedTypeOfPromise(type: unknown) {
            return type === true ? {} : undefined;
        }
    };
    return {
        getTypeAtLocation: isPromise,
        program: {
            getTypeChecker() {
                return checker;
            }
        }
    };
}

function registerPromiseLocationTests(): void {
    test('uses syntax to detect a discarded promise chain when type access is unavailable', function () {
        const messages = verifyCodeWithParserServices('it("", function () { load().then(use); });', {
            program: checkerWithAwaitedTypes(new Map())
        });

        assert.deepStrictEqual(messages.map(readMessageId), [ 'unexpectedPromiseAsyncOperation' ]);
    });

    test('reports a promise passed to a synchronous call at the nested call', function () {
        const services = servicesWithPromises(function (node) {
            return readCalledName(node) === 'load';
        });
        const messages = verifyCodeWithParserServices('it("", function () { use(load()); });', services);

        assert.deepStrictEqual(
            messages.map(function ({ messageId, line, column, endColumn, suggestions }) {
                return { messageId, line, column, endColumn, suggestions };
            }),
            [ {
                messageId: 'unexpectedPromiseAsyncOperation',
                line: 1,
                column: 26,
                endColumn: 32,
                suggestions: undefined
            } ]
        );
    });

    test('reports a discarded promise reference', function () {
        const services = servicesWithPromises(function (node) {
            return node.type === 'Identifier' && node.name === 'pending';
        });
        const messages = verifyCodeWithParserServices('it("", function () { pending; });', services);

        assert.deepStrictEqual(messages.map(readMessageId), [ 'unexpectedPromiseAsyncOperation' ]);
    });

    test('allows passing a promise reference to a synchronous call', function () {
        const services = servicesWithPromises(function (node) {
            return node.type === 'Identifier' && node.name === 'pending';
        });
        const messages = verifyCodeWithParserServices('it("", function () { consume(pending); });', services);

        assert.deepStrictEqual(messages, []);
    });

    test('ignores a promise call inside a discarded function expression', function () {
        const services = servicesWithPromises(function (node) {
            return readCalledName(node) === 'load';
        });
        const messages = verifyCodeWithParserServices('it("", function () { (() => load()); });', services);

        assert.deepStrictEqual(messages, []);
    });

    test('reports a promise call nested inside two synchronous calls', function () {
        const services = servicesWithPromises(function (node) {
            return readCalledName(node) === 'load';
        });
        const messages = verifyCodeWithParserServices('it("", function () { use(format(load())); });', services);

        assert.deepStrictEqual(messages.map(readMessageId), [ 'unexpectedPromiseAsyncOperation' ]);
    });

    test('ignores a promise call inside a function passed to a synchronous call', function () {
        const services = servicesWithPromises(function (node) {
            return readCalledName(node) === 'load';
        });
        const messages = verifyCodeWithParserServices('it("", function () { use(() => load()); });', services);

        assert.deepStrictEqual(messages, []);
    });

    test('leaves an optional promise call unchanged', function () {
        const services = servicesWithPromises(function (node) {
            return node.type === 'ChainExpression';
        });
        const messages = verifyCodeWithParserServices('it("", function () { loader?.load(); });', services);

        assert.deepStrictEqual(
            messages.map(function ({ messageId, suggestions }) {
                return { messageId, suggestions };
            }),
            [ { messageId: 'unexpectedPromiseAsyncOperation', suggestions: undefined } ]
        );
    });

    test('allows scheduled work in a finally block that is only reached by returning a promise', function () {
        const services = servicesWithPromises(function (node) {
            return node.type === 'ThisExpression';
        });
        const source = 'it("", function () { try { return this; } finally { setTimeout(work); } });';

        assert.deepStrictEqual(verifyCodeWithParserServices(source, services), []);
    });
}

function registerParserServiceTests(): void {
    test('no-async-in-sync-tests parser services ignore missing parser services', function () {
        assert.deepStrictEqual(verifyWithParserServices(null), []);
    });

    test('ignores parser services that are not records', function () {
        assert.deepStrictEqual(verifyWithParserServices([]), []);
    });

    test('ignores parser services without type access', function () {
        assert.deepStrictEqual(verifyWithParserServices({}), []);
    });

    test('ignores parser services without a type checker', function () {
        assert.deepStrictEqual(
            verifyWithParserServices({
                getTypeAtLocation() {
                    return {};
                }
            }),
            []
        );
    });

    test('uses syntax to detect a discarded promise chain when the type checker is unavailable', function () {
        const source = 'it("", function () { load().then(use); });';
        const messages = verifyCodeWithParserServices(source, {
            getTypeAtLocation() {
                return { name: 'void' };
            },
            program: {
                getTypeChecker() {
                    return null;
                }
            }
        });

        assert.deepStrictEqual(messages.map(readMessageId), [ 'unexpectedPromiseAsyncOperation' ]);
    });

    test('ignores parser services without promised type inspection', function () {
        assert.deepStrictEqual(
            verifyWithParserServices({
                getTypeAtLocation() {
                    return {};
                },
                program: {
                    getTypeChecker() {
                        return {};
                    }
                }
            }),
            []
        );
    });

    test('ignores parser services with a non-function promised type accessor', function () {
        assert.deepStrictEqual(
            verifyWithParserServices({
                getTypeAtLocation() {
                    return {};
                },
                program: {
                    getTypeChecker() {
                        return {
                            getPromisedTypeOfPromise: {}
                        };
                    }
                }
            }),
            []
        );
    });

    test('ignores type lookup failures', function () {
        const checker = {
            getPromisedTypeOfPromise() {
                return {};
            }
        };
        assert.deepStrictEqual(
            verifyWithParserServices({
                getTypeAtLocation() {
                    throw new Error('boom');
                },
                program: {
                    getTypeChecker() {
                        return checker;
                    }
                }
            }),
            []
        );
    });

    test('ignores promise method names on non-promise typed expressions', function () {
        const checker = {
            getPromisedTypeOfPromise() {
                return undefined;
            }
        };
        const messages = verifyCodeWithParserServices(
            'it("", function () { queryBuilder().catch(function (reason) {}); });',
            {
                getTypeAtLocation() {
                    return 'nonPromise';
                },
                program: {
                    getTypeChecker() {
                        return checker;
                    }
                }
            }
        );

        assert.deepStrictEqual(messages, []);
    });

    test('does not inspect missing returned expressions', function () {
        const checker = {
            getPromisedTypeOfPromise(type: unknown) {
                return type === 'fakePromise' ? {} : undefined;
            }
        };
        const messages = verifyCodeWithParserServices(
            'it("", function () { load(function (error) {}); });',
            {
                getTypeAtLocation(node: unknown) {
                    return typeof node === 'string' ? 'fakePromise' : 'notPromise';
                },
                program: {
                    getTypeChecker() {
                        return checker;
                    }
                }
            }
        );

        assert.strictEqual(messages.length, 1);
        assert.strictEqual(messages[0]?.messageId, 'unexpectedCallbackAsyncOperation');
    });
}

suite('no-async-in-sync-tests with parser services', function () {
    registerParserServiceTests();
    registerPromiseLocationTests();
    registerAwaitedTypeTests();
    registerAwaitedUnionTests();
});
