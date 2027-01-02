# mocha/no-hooks-for-single-child

📝 Disallow hooks with a single direct child.

🚫 This rule is _disabled_ in the ✅ `recommended` [config](https://github.com/lo1tuma/eslint-plugin-mocha#configs).

💡 This rule is manually fixable by [editor suggestions](https://eslint.org/docs/latest/use/core-concepts#rule-suggestions).

<!-- end auto-generated rule header -->

Mocha proposes hooks that allow code to be run before or after every or all tests. This helps define a common setup or teardown process for every test. These hooks are not useful when they apply to only one test or suite, because it is usually clearer to move the setup or teardown closer to it.

## Rule Details

This rule looks for every call to `before`, `after`, `beforeEach` and `afterEach` and reports them when the surrounding suite contains only one test or suite. Everything inside nested suites counts too, so a hook next to a single suite with tests is allowed.

The following patterns are considered warnings:

```js
describe('foo', function () {
    before(function () {/* ... */}); // Not allowed because the suite contains only one empty suite.

    describe('bar', function () {});
});

describe('foo', function () {
    after(function () {/* ... */}); // Not allowed because the suite contains only one test.

    it('should XYZ', function () {
        /* ... */
    });
});

describe('foo', function () {
    beforeEach(function () {/* ... */}); // Not allowed because the suite contains no tests or suites.
});
```

These patterns would not be considered warnings:

```js
describe('foo', function () {
    before(function () {/* ... */});

    it('should XYZ', function () {
        /* ... */
    });

    it('should ABC', function () {
        /* ... */
    });
});

describe('foo', function () {
    before(function () {/* ... */});

    it('should XYZ', function () {
        /* ... */
    });

    describe('bar', function () {
        /* ... */
    });
});

describe('foo', function () {
    before(function () {/* ... */});

    describe('bar', function () {
        it('should XYZ', function () {
            /* ... */
        });
    });
});
```

## Options

This rule supports the following options:

- `allow`: An array containing the names of hooks to allow. This might be used to allow writing `after` hooks to run clean-up code. Defaults to an empty array.

```json
{
    "rules": {
        "mocha/no-hooks-for-single-child": ["error", { "allow": ["after"] }]
    }
}
```

## Editor suggestion

For one direct test, the suggestion moves eligible setup and teardown into that test. Simple shared fixtures become test-local variables, and teardown runs in `finally` after successful fixture creation. A direct child suite can contain several tests, so its fixture placement requires manual review.

## When Not To Use It

- If you use another library which exposes a similar API as mocha (e.g. `before`, `after`), you should turn this rule off, because it would raise warnings.
- If you turned `no-hooks` on, you should turn this rule off, because it would raise several warnings for the same root cause.
