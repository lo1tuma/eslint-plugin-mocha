# mocha/no-async-in-sync-tests

📝 Disallow async operations in synchronous tests or hooks.

💼 This rule is enabled in the ✅ `recommended` [config](https://github.com/lo1tuma/eslint-plugin-mocha#configs).

💡 This rule is manually fixable by [editor suggestions](https://eslint.org/docs/latest/use/core-concepts#rule-suggestions).

<!-- end auto-generated rule header -->

Mocha only waits for asynchronous work when a test or hook uses one of Mocha's async entry points: a `done` callback, an `async` function, or a returned promise.

This rule catches suspicious async work on paths that complete without using a `done` callback or returning a promise. Returning a promise on one branch still allows the rule to report work on a branch that can complete synchronously.

## Options

This rule supports the following options:

- `allowedAsyncMethods`: Allows specific scheduling APIs that would otherwise be reported, such as `setTimeout` or `process.nextTick`. Defaults to `[]`.

```json
{
    "rules": {
        "mocha/no-async-in-sync-tests": ["error", {
            "allowedAsyncMethods": ["setTimeout"]
        }]
    }
}
```

## Rule Details

The rule checks synchronous Mocha tests and hooks for two patterns:

- Promise-based work that is started without being returned. A promise in a variable counts when nothing uses that variable.
- Callback-based work where an inline callback starts with an `err` or `error` parameter.
- Scheduled async work started via APIs such as `setTimeout`, `queueMicrotask`, or `process.nextTick`.

When TypeScript parser services with type information are available, promise detection uses the exact `PromiseLike` return type of the expression. Without type information, the rule falls back to `.then()`, `.catch()`, and `.finally()` call chains. A returned value then also counts as a promise when it comes from a method such as `Promise.all()`, from a call or constructor that receives such a promise, also inside an array or object, or from a variable that one was assigned to.

The following patterns are considered warnings:

```js
it('loads data', function () {
    loadData(function (error, result) {
        expect(error).to.not.exist;
        expect(result).to.deep.equal({ ok: true });
    });
});

it('loads data', function () {
    loadData().then(function (result) {
        expect(result).to.deep.equal({ ok: true });
    });
});

it('loads data', function () {
    const loading = loadData().then(check);
});

before(function () {
    initialize().finally(cleanup);
});

it('schedules work', function () {
    process.nextTick(function () {
        expect(true).to.equal(true);
    });
});
```

These patterns would not be considered warnings:

```js
it('loads data', function (done) {
    loadData(function (error, result) {
        expect(error).to.not.exist;
        expect(result).to.deep.equal({ ok: true });
        done();
    });
});

it('loads data', async function () {
    expect(await loadData()).to.deep.equal({ ok: true });
});

it('loads data', function () {
    return loadData().then(function (result) {
        expect(result).to.deep.equal({ ok: true });
    });
});

it('loads several entries', function () {
    return Promise.all([ loadFirst().then(check), loadSecond().then(check) ]);
});

it('schedules work explicitly', function (done) {
    setTimeout(done, 0);
});
```

## Editor suggestion

The editor can add `return` to an eligible final promise expression so Mocha waits for its result.

## When Not To Use It

- If your project intentionally mixes synchronous Mocha callbacks with background async work.
- If the JavaScript fallback heuristics are too noisy for your codebase.

## Further Reading

- [Asynchronous code](https://mochajs.org/#asynchronous-code)
