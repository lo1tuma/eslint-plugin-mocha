import type { RuleTester } from 'eslint';

export type RuleTests = Readonly<Parameters<RuleTester['run']>[2]>;

const unserializableHook = {
    before(): void {
        return undefined;
    }
};

export function withoutDuplicateDetection(tests: RuleTests): RuleTests {
    return {
        ...tests,
        valid: tests.valid.map(function (testCase) {
            return { ...unserializableHook, ...typeof testCase === 'string' ? { code: testCase } : testCase };
        }),
        invalid: tests.invalid.map(function (testCase) {
            return { ...unserializableHook, ...testCase };
        })
    };
}
