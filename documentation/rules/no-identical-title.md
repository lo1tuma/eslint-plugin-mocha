# mocha/no-identical-title

📝 Disallow identical titles.

💼 This rule is enabled in the ✅ `recommended` [config](https://github.com/lo1tuma/eslint-plugin-mocha#configs).

<!-- end auto-generated rule header -->

Having identical titles for two different tests or test suites may create confusion. For example, when a test with the same title as another test in the same test suite fails, it is harder to know which one failed and thus harder to fix.

## Rule Details

This rule reports two sibling suites or two sibling tests with the same statically known title. It can compare string literals, template literals, and constants whose values are known at lint time.

The following patterns are considered warnings:

```js
describe('foo', function () {
    it('should do bar', function () {});
    it('should do bar', function () {}); // Has the same title as the previous test

    describe('baz', function () {
        // ...
    });

    describe('baz', function () { // Has the same title as a previous test suite
        // ...
    });
});
```

These patterns would not be considered warnings:

```js
describe('foo', function () {
    it('should do foo', function () {});
    it('should do bar', function () {});

    // Has the same name as a parent test suite, which is fine
    describe('foo', function () {
        // Has the same name as a test in a parent test suite, which is fine
        it('should do foo', function () {});
        it('should work', function () {});
    });

    describe('baz', function () { // Has the same title as a previous test suite
        // Has the same name as a test in a sibling test suite, which is fine
        it('should work', function () {});
    });
});
```
