import os from 'node:os';
import { performance as performanceHooks } from 'node:perf_hooks';
import { setImmediate as waitForPendingCallbacks } from 'node:timers/promises';
import { getHeapSpaceStatistics } from 'node:v8';

const [ { speed: cpuSpeed } = { speed: 0 } ] = os.cpus();

export { cpuSpeed };

export async function importFresh(modulePath: string): Promise<void> {
    const cacheBuster = `${performanceHooks.now()}_${process.hrtime.bigint().toString()}`;
    const cacheBustingModulePath = `${modulePath}?buster=${cacheBuster}`;

    await import(cacheBustingModulePath);
}

type Task = () => Promise<void> | void;
type ReadMemory = () => number;

function median(list: readonly number[]): number {
    const listParts = 2;
    const sortedList = Array.from(list).toSorted(function (left, right) {
        return left - right;
    });
    const medianIndex = Math.floor(sortedList.length / listParts);
    const lowerValue = sortedList[medianIndex - 1] ?? 0;
    const upperValue = sortedList[medianIndex] ?? 0;

    if (sortedList.length % listParts === 0) {
        return (lowerValue + upperValue) / listParts;
    }

    return upperValue;
}

async function measureMedian(measure: () => Promise<number>, count: number): Promise<number> {
    const results: number[] = [];

    for (let iteration = 0; iteration < count; iteration += 1) {
        results.push(await measure());
    }

    return median(results);
}

export async function measureMedianDuration(task: Task, count: number): Promise<number> {
    return measureMedian(async function () {
        const startTime = performanceHooks.now();
        await task();
        return performanceHooks.now() - startTime;
    }, count);
}

const garbageCollectionPasses = 3;
const thoroughGarbageCollection = { flavor: 'last-resort', type: 'major' } as const;
const compiledCodeSpaces: ReadonlySet<string> = new Set([
    'code_space',
    'code_large_object_space',
    'trusted_space',
    'trusted_large_object_space'
]);

export function getHeapMemory(): number {
    return process.memoryUsage().heapUsed;
}

export function getHeapMemoryWithoutCompiledCode(): number {
    return getHeapSpaceStatistics().reduce(function (total, space) {
        return compiledCodeSpaces.has(space.space_name) ? total : total + space.space_used_size;
    }, 0);
}

async function measureRetainedMemory(readMemory: ReadMemory): Promise<number> {
    if (globalThis.gc === undefined) {
        throw new Error('Memory benchmarks need Node.js to run with --expose-gc.');
    }

    for (let pass = 0; pass < garbageCollectionPasses; pass += 1) {
        await waitForPendingCallbacks();
        globalThis.gc(thoroughGarbageCollection);
    }

    return readMemory();
}

export async function measureMedianMemoryGrowth(
    task: Task,
    count: number,
    readMemory: ReadMemory
): Promise<number> {
    const growth: number[] = [];
    let previousMemory: number | null = null;

    for (let iteration = 0; iteration < count; iteration += 1) {
        // Collecting again before the next task can discard warmed code.
        const startMemory = previousMemory ?? await measureRetainedMemory(readMemory);
        await task();
        previousMemory = await measureRetainedMemory(readMemory);
        growth.push(previousMemory - startMemory);
    }

    return median(growth);
}
