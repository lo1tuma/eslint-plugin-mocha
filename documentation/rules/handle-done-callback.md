# mocha/handle-done-callback

📝 Enforces handling of callbacks for async tests in every branch.

💼 This rule is enabled in the ✅ `recommended` [config](https://github.com/lo1tuma/eslint-plugin-mocha#configs).

<!-- end auto-generated rule header -->

Mocha lets you write asynchronous tests by accepting a `done` callback. Forgetting to call it usually means the test times out.

Example:

```js
it('should work', function (done) {
    fetchData(options, function (error, data) {
        expect(error).not.to.be.ok;
        expect(data).to.deep.equal({ foo: 'bar' });
        // done callback was not called
    });
});
```

In this example, the `done` callback is never called, so the test times out.

## Rule Details

This rule checks functions passed to `it`, `test`, `specify`, and the standard Mocha hooks.
The callback must be called or handed off on every reachable path that completes normally.

The following patterns are considered warnings:

```js
it('foo', function (done) {});

it('foo', function (done) {
    asyncFunction(function (err, result) {
        expect(err).to.not.exist;
    });
});

it('foo', function (done) {
    if (ready) {
        done();
    }
});

before(function (done) {
    asyncInitialization(function () {
        initialized = true;
    });
});
```

These patterns would not be considered warnings:

```js
it('foo', function (done) {
    done();
});

it('foo', function (done) {
    if (ready) {
        done();
    } else {
        setTimeout(done, 0);
    }
});

it('foo', function (done) {
    asyncFunction(function (err, result) {
        expect(err).to.not.exist;
        done();
    });
});

it('foo', function (done) {
    if (ready) {
        done();
    } else {
        this.skip();
    }
});

it('foo', function (done) {
    asyncFunction({ callback: done });
});

it('foo', function (done) {
    asyncFunction({ hooks: { end: done } });
});

it('foo', function (done) {
    const stream = {
        end() {
            done();
        }
    };
    stream.end();
});

it('foo', function (done) {
    class Listener {
        end() {
            done();
        }
    }
    asyncFunction(new Listener());
});

it('foo', function (done) {
    request.onload = () => {
        done();
    };
    request.send();
});

let finishTest;

emitter.on('end', function () {
    finishTest();
});

it('foo', function (done) {
    finishTest = done;
    emitter.start();
});

it('foo', function (done) {
    const finish = () => {
        cleanup();
        done();
    };
    asyncFunction(finish);
});

it('foo', function (done) {
    loadData()
        .then(function () {
            done();
        })
        .catch(function (error) {
            done(error);
        });
});

before(function (done) {
    asyncInitialization(function () {
        initialized = true;
        done();
    });
});
```

Declaring a nested function that calls `done` does not count unless the current path calls that function or hands it off.
Storing `done` in a variable outside the test hands it off, as long as something reads that variable.
A variable that holds `done.bind(...)` counts as `done`, also in nested functions.
A variable may get its function or object later, as long as every assignment is in the block that declares the variable.
Methods of a local class count when they are called or when an instance is handed off, including private methods and methods inherited from another local class.
The same applies to a field that holds `done` itself.
An object that holds `done` can be used in nested functions.
Its functions may be added or replaced later, as long as every assignment is in the block that declares the object and comes before the nested function.
When a method of the object uses such a function, the assignment must come before the first use of the object.
Inside a method, `this` is the object or an instance of the class that contains the method, or of one of its local child classes.
When a class extends a class that is not defined in the same file, calling a method that is missing in the file counts as handing off the instance.

When linting TypeScript, a typed `this` parameter is not treated as a `done` callback:

```ts
before(function (this: Mocha.Context) {
    this.timeout(6000);
});
```

## Options

This rule supports one option:

- `ignorePending`: When `true`, skipped test cases are ignored. Default: `false`.

```json
{
    "rules": {
        "mocha/handle-done-callback": ["error", { "ignorePending": true }]
    }
}
```

## When Not To Use It

If you do not write asynchronous tests, you can disable this rule.

## Further Reading

- [Asynchronous code](https://mochajs.org/#asynchronous-code)
