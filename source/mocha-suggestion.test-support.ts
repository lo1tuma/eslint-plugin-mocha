import assert from 'node:assert';
import { Linter } from 'eslint';
import { getLastOrThrow } from './list.ts';
import plugin from './plugin.ts';

export type RuleName = keyof typeof plugin.rules;
type Suggestion = Readonly<NonNullable<Linter.LintMessage['suggestions']>[number]>;

type ExactEdit = { readonly output: string; readonly description: string; };
export type SuggestionExpectation = ExactEdit | string | null;
type AppliedSuggestion = { readonly code: string; readonly description: string; };

function applySourceEdit(code: string, fix: Readonly<Suggestion['fix']>): string {
    const { range, text } = fix;
    return code.slice(0, range[0]) + text + code.slice(range[1]);
}

function applyFix(code: string, suggestion: Readonly<Suggestion>): AppliedSuggestion {
    return {
        code: applySourceEdit(code, suggestion.fix),
        description: suggestion.desc
    };
}

type ExpectedEdit = { readonly change: NonNullable<SuggestionExpectation>; readonly originalReportCount: number; };

function assertSuggestedEdit(
    linter: Linter,
    config: Readonly<Linter.Config>,
    updated: Readonly<AppliedSuggestion>,
    expected: Readonly<ExpectedEdit>
): void {
    if (typeof expected.change === 'string') {
        assert.ok(updated.code.includes(expected.change), updated.code);
    } else {
        assert.deepStrictEqual(updated, { code: expected.change.output, description: expected.change.description });
    }
    const reports = linter.verify(updated.code, config);
    assert.deepStrictEqual(
        reports.filter(function (report) {
            return report.fatal === true;
        }),
        []
    );
    assert.ok(reports.length < expected.originalReportCount, updated.code);
}

export function checkSuggestionBoundary(
    rule: RuleName,
    code: string,
    change: SuggestionExpectation,
    extraConfig: Readonly<Linter.Config>
): void {
    const linter = new Linter();
    const config: Linter.Config = { plugins: { mocha: plugin }, rules: { [`mocha/${rule}`]: 'error' }, ...extraConfig };
    const messages = linter.verify(code, config);
    assert.strictEqual(messages[0]?.ruleId, `mocha/${rule}`);
    assert.strictEqual(linter.verifyAndFix(code, config).fixed, false);
    const suggestions = messages.flatMap(function (message) {
        return message.suggestions ?? [];
    });
    if (change === null) {
        assert.deepStrictEqual(suggestions, []);
    } else {
        assertSuggestedEdit(linter, config, applyFix(code, getLastOrThrow(suggestions)), {
            change,
            originalReportCount: messages.length
        });
    }
}

type ExpectedReport = {
    readonly messageId: string;
    readonly line: number;
    readonly column: number;
    readonly fix: string | null;
    readonly suggestions: readonly ExactEdit[];
};

function assertParses(linter: Linter, config: Readonly<Linter.Config>, code: string): void {
    assert.deepStrictEqual(linter.verify(code, { ...config, rules: {} }), [], code);
}

export function checkRuleEdits(
    rule: RuleName,
    code: string,
    expected: readonly ExpectedReport[],
    extraConfig: Readonly<Linter.Config>
): void {
    const config: Linter.Config = { plugins: { mocha: plugin }, rules: { [`mocha/${rule}`]: 'error' }, ...extraConfig };
    const linter = new Linter();
    const messages = linter.verify(code, config);
    const reports = messages.map(function ({ ruleId, messageId, line, column, fix, suggestions }) {
        assert.strictEqual(ruleId, `mocha/${rule}`);
        return {
            messageId,
            line,
            column,
            fix: fix === undefined ? null : applySourceEdit(code, fix),
            suggestions: (suggestions ?? []).map(function (suggestion) {
                return { description: suggestion.desc, output: applySourceEdit(code, suggestion.fix) };
            })
        };
    });
    assert.deepStrictEqual(reports, expected);
    for (const { fix, suggestions } of reports) {
        if (fix !== null) {
            assertParses(linter, config, fix);
        }
        for (const suggestion of suggestions) {
            assertParses(linter, config, suggestion.output);
        }
    }
}
