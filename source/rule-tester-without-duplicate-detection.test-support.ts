import { type Rule, RuleTester } from 'eslint';

type RuleTests = Readonly<Parameters<RuleTester['run']>[2]>;

const unserializableHook = {
    before(): void {
        return undefined;
    }
};

// eslint-disable-next-line restricted-syntax/no-class-declaration -- RuleTester is only customizable by subclassing
export class RuleTesterWithoutDuplicateDetection extends RuleTester {
    public override run(name: string, rule: Readonly<Rule.RuleModule>, tests: RuleTests): void {
        super.run(name, rule, {
            ...tests,
            valid: tests.valid.map(function (testCase) {
                return { ...unserializableHook, ...typeof testCase === 'string' ? { code: testCase } : testCase };
            }),
            invalid: tests.invalid.map(function (testCase) {
                return { ...unserializableHook, ...testCase };
            })
        });
    }
}
