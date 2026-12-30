import assert from 'node:assert';
import { suite, test } from 'mocha';
import {
    cpuSpeed,
    getHeapMemory,
    importFresh,
    measureMedianDuration,
    measureMedianMemoryGrowth
} from './measure.ts';

const iterations = 50;

suite('startup / require time', function () {
    test('should not take longer as the defined budget to require the plugin', async function () {
        const cpuAgnosticBudget = 10_000;
        const budget = cpuAgnosticBudget / cpuSpeed;

        const medianDuration = await measureMedianDuration(async function () {
            await importFresh('../source/plugin.js');
        }, iterations);

        assert.strictEqual(
            medianDuration < budget,
            true,
            `Expected duration ${medianDuration} to be lower than budget ${budget}`
        );
    });

    test('should not retain more memory than the defined budget after requiring the plugin', async function () {
        const budget = 75_000;

        const medianMemoryGrowth = await measureMedianMemoryGrowth(
            async function () {
                await importFresh('../source/plugin.js');
            },
            iterations,
            getHeapMemory
        );

        assert.strictEqual(
            medianMemoryGrowth < budget,
            true,
            `Expected retained memory growth ${medianMemoryGrowth} to be lower than budget ${budget}`
        );
    });
});
