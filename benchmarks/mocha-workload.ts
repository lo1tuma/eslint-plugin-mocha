export const mochaWorkload = [
    `
        import { describe, before, it, suite, test } from 'mocha';

        const execute = () => Promise.resolve({ id: 1 });
        const format = (value) => String(value);
        const register = describe;
        const registerTest = it;
        const scenario = registerTest;
        const key = 'only';
        const focus = scenario[key];

        before(function () {});
        if (Date.now() > 0) {
            scenario('conditional', function () {});
        }
        focus('exclusive', function () {});
        scenario.skip('pending', function () {});

        register('Billing', function () {
            const configure = () => ({ currency: 'EUR' });
            configure();
            this.timeout(500);
            this.slow(100);
            this.retries(2);
            before(function () {});
            before(function () {});
            scenario('', function () {});

            scenario('duplicate', function () {
                format(execute());
                scenario('nested', function () {});
            });
            scenario('duplicate', function () {});
            describe('nested suite', async function () {});
        });
        suite('Second suite', function () {
            test('child', () => {});
        });

        export const fixture = execute;
    `,
    `
        import { describe, it } from 'mocha';

        describe('Callbacks', function () {
            it('should call done twice', function (done) {
                const complete = done;
                complete();
                done();
                console.log('after completion');
            });

            it('should handle errors', function (done) {
                if (Date.now() < 0) {
                    done(new Error('failed'));
                }
                done();
            });

            it('should use the callback', function (done) {
                console.log('callback never called');
            });

            it('should choose an async style', async function (done) {
                done();
            });

            it('should avoid a value with done', function (done) {
                return Promise.resolve().then(function () {
                    done();
                });
            });

            it('should avoid a value from async', async function () {
                return await Promise.resolve(1);
            });
        });
    `,
    `
        import { suite as registerSuite, setup, test as registerTest } from 'mocha';

        const register = registerSuite;
        const readInvoice = () => Promise.resolve({ amount: 125 });
        const verifyInvoice = (value) => Boolean(value);
        const scenario = registerTest;

        register('invoice', function () {
            setup(function () {
                verifyInvoice(readInvoice());
            }).timeout(500);
            scenario('should inspect invoice items', function () {
                const total = 125;
                verifyInvoice(total);
                setTimeout(function () {}, 1);
            });
        });
    `
] as const;
