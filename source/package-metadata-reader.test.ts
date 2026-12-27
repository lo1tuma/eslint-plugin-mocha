import assert from 'node:assert';
import { suite, test } from 'mocha';
import { createPackageMetadataReader } from './package-metadata-reader.ts';

suite('package metadata reader', function () {
    test('skips missing package files when reading throws an ENOENT-shaped record', async function () {
        const visitedPaths: string[] = [];
        const readClosestPackageMetadata = createPackageMetadataReader({
            async readPackageJson(packageJsonPath) {
                visitedPaths.push(packageJsonPath);

                if (packageJsonPath === '/virtual/project/source/package.json') {
                    throw Object.assign(new Error('missing package metadata'), { code: 'ENOENT' });
                }
                return {
                    name: 'eslint-plugin-mocha',
                    version: '11.3.0'
                };
            }
        });

        const metadata = await readClosestPackageMetadata('file:///virtual/project/source/plugin.js');

        assert.deepStrictEqual(
            { visitedPaths, metadata },
            {
                visitedPaths: [
                    '/virtual/project/source/package.json',
                    '/virtual/project/package.json'
                ],
                metadata: {
                    name: 'eslint-plugin-mocha',
                    version: '11.3.0'
                }
            }
        );
    });

    test('rethrows read errors with another error code', async function () {
        const readClosestPackageMetadata = createPackageMetadataReader({
            async readPackageJson() {
                throw Object.assign(new Error('permission denied'), { code: 'EACCES' });
            }
        });

        await assert.rejects(async function () {
            await readClosestPackageMetadata('file:///virtual/project/plugin.js');
        }, function (error: unknown) {
            return error instanceof Error && error.message === 'permission denied';
        });
    });

    test('parses metadata from the package manifest', async function () {
        const readClosestPackageMetadata = createPackageMetadataReader({
            async readPackageJson() {
                return {
                    name: 'eslint-plugin-mocha',
                    version: '11.3.0'
                };
            }
        });

        const metadata = await readClosestPackageMetadata('file:///virtual/project/plugin.js');

        assert.deepStrictEqual(metadata, {
            name: 'eslint-plugin-mocha',
            version: '11.3.0'
        });
    });
});
