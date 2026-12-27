import type { Rule, SourceCode } from 'eslint';

type SourceAnalysis<Result> = (context: Readonly<Rule.RuleContext>) => Result;

export function cachePerSourceAndSettings<Result>(
    analyze: SourceAnalysis<Result>
): SourceAnalysis<Result> {
    const resultsBySettings = new Map<string, WeakMap<SourceCode, Result>>();

    return function (context) {
        const settingsKey = JSON.stringify(context.settings);
        const resultsBySource = resultsBySettings.get(settingsKey) ?? new WeakMap<SourceCode, Result>();
        const result = resultsBySource.get(context.sourceCode) ?? analyze(context);

        resultsBySettings.set(settingsKey, resultsBySource);
        resultsBySource.set(context.sourceCode, result);

        return result;
    };
}
