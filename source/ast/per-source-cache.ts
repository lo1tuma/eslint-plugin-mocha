import type { Rule, SourceCode } from 'eslint';

type SourceAnalysis<Result> = (context: Readonly<Rule.RuleContext>) => Result;

export function cachePerSourceAndSettings<Result>(
    analyze: SourceAnalysis<Result>
): SourceAnalysis<Result> {
    const resultsBySettings = new Map<string, WeakMap<SourceCode, Result>>();

    function analyzeAndCache(
        context: Readonly<Rule.RuleContext>,
        settingsKey: string,
        resultsBySource: Readonly<WeakMap<SourceCode, Result>>
    ): Result {
        const result = analyze(context);
        resultsBySettings.set(settingsKey, resultsBySource);
        resultsBySource.set(context.sourceCode, result);
        return result;
    }

    return function (context) {
        const settingsKey = JSON.stringify(context.settings);
        const resultsBySource = resultsBySettings.get(settingsKey) ?? new WeakMap<SourceCode, Result>();

        return resultsBySource.get(context.sourceCode) ?? analyzeAndCache(context, settingsKey, resultsBySource);
    };
}
