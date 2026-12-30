import assert from 'node:assert';
import fileSystem from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { clearCaches, meta, parseForESLint } from '@typescript-eslint/parser';
import { Linter } from 'eslint';
import { suite, test } from 'mocha';
import mochaPlugin from '../source/plugin.ts';
import {
    cpuSpeed,
    getHeapMemoryWithoutCompiledCode,
    measureMedianDuration,
    measureMedianMemoryGrowth
} from './measure.ts';
import { mochaWorkload } from './mocha-workload.ts';

type BenchmarkFile = {
    readonly filename: string;
    readonly source: string;
};
type BenchmarkProject = {
    readonly directory: string;
    readonly files: readonly BenchmarkFile[];
};
type BenchmarkWorkload = {
    readonly fileCount: number;
    readonly iterations: number;
    readonly runtimeBudgetMs: number;
};

const { configs: { all } } = mochaPlugin;
const typescriptParser = { meta, parseForESLint };
const pairedCpuAgnosticBudget = 2_000_000;
const pairedWorkload: BenchmarkWorkload = {
    fileCount: 60,
    iterations: 5,
    runtimeBudgetMs: pairedCpuAgnosticBudget / cpuSpeed
};
const bulkWorkload: BenchmarkWorkload = { fileCount: 350, iterations: 50, runtimeBudgetMs: 1300 };

async function writeProject(directory: string, fileCount: number): Promise<readonly BenchmarkFile[]> {
    const copies = Math.ceil(fileCount / mochaWorkload.length);
    const files = Array
        .from({ length: copies }, function (_unused, copy) {
            return mochaWorkload.map(function (source, index) {
                return { filename: path.join(directory, `case-${copy}-${index}.ts`), source };
            });
        })
        .flat()
        .slice(0, fileCount);

    const project = {
        compilerOptions: { types: [], target: 'ES2023', module: 'NodeNext' },
        include: [ '*.ts' ]
    };
    await Promise.all([
        fileSystem.writeFile(path.join(directory, 'tsconfig.json'), JSON.stringify(project)),
        ...files.map(async function ({ filename, source }) {
            await fileSystem.writeFile(filename, source);
        })
    ]);
    return files;
}

async function withBenchmarkProject(
    fileCount: number,
    run: (project: Readonly<BenchmarkProject>) => Promise<void> | void
): Promise<void> {
    const prefix = fileURLToPath(new URL('../../all-rules-', import.meta.url));
    const directory = await fileSystem.mkdtemp(prefix);
    try {
        const files = await writeProject(directory, fileCount);
        await run({ directory, files });
    } finally {
        clearCaches();
        await fileSystem.rm(directory, { recursive: true, force: true });
    }
}

function createFileLinter(
    directory: string,
    projectService: boolean,
    parser: Readonly<typeof typescriptParser>
): (file: Readonly<BenchmarkFile>) => Linter.LintMessage[] {
    const config: Linter.Config[] = [ all, {
        files: [ '**/*.ts' ],
        languageOptions: {
            parser,
            parserOptions: { projectService, tsconfigRootDir: directory }
        },
        settings: { mocha: { interface: 'require' } },
        rules: { 'mocha/valid-suite-title': [ 'error', { pattern: '^[a-z]' } ] }
    } ];
    const linter = new Linter({ cwd: directory });
    return function ({ filename, source }) {
        return linter.verify(source, config, filename);
    };
}

function lintProject(project: Readonly<BenchmarkProject>, projectService: boolean): void {
    const lintFile = createFileLinter(project.directory, projectService, typescriptParser);
    for (const file of project.files) {
        lintFile(file);
    }
}

function countTypeLookups(project: Readonly<BenchmarkProject>): number {
    let lookups = 0;
    const parser: typeof typescriptParser = {
        meta,
        parseForESLint(code, options) {
            const parsed = parseForESLint(code, options);
            const { services } = parsed;
            if (services.program === null) {
                throw new Error('Expected TypeScript parser services');
            }
            const { getTypeAtLocation } = services;
            return {
                ...parsed,
                services: {
                    ...services,
                    getTypeAtLocation(node) {
                        lookups += 1;
                        return getTypeAtLocation(node);
                    }
                }
            };
        }
    };
    const lintFile = createFileLinter(project.directory, true, parser);
    for (const file of project.files) {
        lintFile(file);
    }
    return lookups;
}

const parserModes = [
    { name: 'syntax only', projectService: false },
    { name: 'with type information', projectService: true }
] as const;

const ruleIds = new Set(
    Object.keys(mochaPlugin.rules).map(function (rule) {
        return `mocha/${rule}`;
    })
);

function registerRuleCoverage(projectService: boolean): void {
    test('reports a violation from every enabled rule', async function () {
        await withBenchmarkProject(mochaWorkload.length, function ({ directory, files }) {
            const messages = files.flatMap(createFileLinter(directory, projectService, typescriptParser));
            const reportedRuleIds = new Set(messages.map(function ({ ruleId }) {
                return ruleId;
            }));

            assert.deepStrictEqual(reportedRuleIds, ruleIds);
        });
    });
}

function registerPerformanceTests(projectService: boolean, workload: Readonly<BenchmarkWorkload>): void {
    const { fileCount, iterations, runtimeBudgetMs } = workload;
    test('stays within the lint runtime budget', async function () {
        await withBenchmarkProject(fileCount, async function (project) {
            const duration = await measureMedianDuration(function () {
                lintProject(project, projectService);
            }, iterations);

            assert.ok(duration < runtimeBudgetMs, `Median lint time ${duration} ms exceeded ${runtimeBudgetMs} ms`);
        });
    });

    test('stays within the retained memory budget after warmup', async function () {
        await withBenchmarkProject(fileCount, async function (project) {
            const budget = 187_500;
            lintProject(project, projectService);
            const growth = await measureMedianMemoryGrowth(
                function () {
                    lintProject(project, projectService);
                },
                iterations,
                getHeapMemoryWithoutCompiledCode
            );

            assert.ok(growth < budget, `Expected median retained memory growth ${growth} bytes below ${budget} bytes`);
        });
    });
}

suite('all Mocha rules on imported test registrations', function () {
    suite('350-file syntax workload', function () {
        registerPerformanceTests(false, bulkWorkload);
    });

    for (const { name, projectService } of parserModes) {
        suite(name, function () {
            registerRuleCoverage(projectService);
            registerPerformanceTests(projectService, pairedWorkload);
        });
    }

    test('stays within the TypeScript lookup budget', async function () {
        await withBenchmarkProject(mochaWorkload.length, function (project) {
            const lookups = countTypeLookups(project);
            const budget = 7;
            assert.ok(lookups <= budget, `TypeScript lookups ${lookups} exceeded ${budget}`);
        });
    });

    test('reports a nested promise based on its TypeScript type', async function () {
        await withBenchmarkProject(mochaWorkload.length, function ({ directory, files }) {
            const messages = files.flatMap(createFileLinter(directory, true, typescriptParser));
            const hasTypedViolation = messages.some(function ({ ruleId, messageId }) {
                return ruleId === 'mocha/no-async-in-sync-tests' && messageId === 'unexpectedPromiseAsyncOperation';
            });

            assert.strictEqual(hasTypedViolation, true);
        });
    });
});
