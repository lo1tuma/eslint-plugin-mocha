# mocha/no-async-and-done

📝 Disallow async functions that also use a Mocha callback.

💼 This rule is enabled in the ✅ `recommended` [config](https://github.com/lo1tuma/eslint-plugin-mocha#configs).

💡 This rule is manually fixable by [editor suggestions](https://eslint.org/docs/latest/use/core-concepts#rule-suggestions).

<!-- end auto-generated rule header -->

Mocha supports asynchronous tests and hooks in three distinct ways:

- Provide a callback parameter such as `done`
- Return a promise
- Use an `async` function

Mixing an `async` function with a callback parameter does both at once and triggers Mocha's "overspecified resolution method" error.

Mocha uses the function's runtime arity to select callback mode. A defaulted or rest first parameter has arity zero.

## Rule Details

Examples of **incorrect** code for this rule:

```js
it('loads data', async function (done) {
    done();
});

beforeEach(async (done) => {
    await setup();
    done();
});
```

Examples of **correct** code for this rule:

```js
it('loads data', function (done) {
    loadData(done);
});

it('loads data', async function () {
    await loadData();
});
```

## Further Reading

- [Asynchronous code](https://mochajs.org/#asynchronous-code)

## Editor suggestion

When the completion mechanism is clear, the editor can remove an unused callback parameter or remove an unnecessary `async` keyword.
