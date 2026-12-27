import assert from 'node:assert';
import { Linter } from 'eslint';
import { suite, test } from 'mocha';
import mochaPlugin from '../source/plugin.ts';
import { cpuSpeed, measureMedianDuration, measureMedianMemoryGrowth } from './measure.ts';

const { configs: { all } } = mochaPlugin;

type Options = {
    readonly numberOfFiles: number;
};

function lintManyFilesWithAllRecommendedRules(options: Readonly<Options>): void {
    const { numberOfFiles } = options;
    const linter = new Linter();

    const config: Linter.Config[] = [ all, {
        languageOptions: {
            sourceType: 'script',
            ecmaVersion: 2018
        }
    } ];

    Array.from({ length: numberOfFiles }).forEach(function (_value, index) {
        const codeToLint = `
            'use strict';
            const assert = require('assert');
            const sinon = require('sinon');
            const sut = require('./sut');

            describe('SUT ${index}', function () {
                let fooStub;

                before(() => {
                    fooStub = sinon.stub(sut, 'foo');
                });

                after(() => {
                    fooStub.restore();
                });

                beforeEach(function (done) {
                    done();
                });

                afterEach(() => {
                    fooStub.reset();
                });

                it('should work', async function () {
                    const bar = {};

                    await sut(bar);

                    assert(fooStub.callCount === 42);
                });

                describe('nested suite', async () => {
                    beforeEach(async function () {
                        await sleep(200);
                    });

                    xit('doesn’t work yet', function () {
                        sut();
                    });
                });

                context('more context', function () {
                    it.only('only here it works', () => {
                        sut();
                        assert(true);
                    });
                });
            });
        `;

        linter.verify(codeToLint, config);
    });
}

const iterations = 50;

suite('runtime', function () {
    test('should not take longer as the defined budget to lint many files with the recommended config', async function () {
        const cpuAgnosticBudget = 4_000_000;
        const budget = cpuAgnosticBudget / cpuSpeed;

        const medianDuration = await measureMedianDuration(function () {
            lintManyFilesWithAllRecommendedRules({ numberOfFiles: 350 });
        }, iterations);

        assert.strictEqual(
            medianDuration < budget,
            true,
            `Expected duration ${medianDuration} to be lower than budget ${budget}`
        );
    });

    test('should not retain more memory than the defined budget after linting many files with the recommended config', async function () {
        const budget = 250_000;

        const medianMemoryGrowth = await measureMedianMemoryGrowth(function () {
            lintManyFilesWithAllRecommendedRules({ numberOfFiles: 350 });
        }, iterations);

        assert.strictEqual(
            medianMemoryGrowth < budget,
            true,
            `Expected retained memory growth ${medianMemoryGrowth} to be lower than budget ${budget}`
        );
    });
});
