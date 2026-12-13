import assert from 'node:assert';
import { Linter } from 'eslint';
import { getLastOrThrow } from './list.ts';
import plugin from './plugin.ts';

export type RuleName = keyof typeof plugin.rules;
type Suggestion = Readonly<NonNullable<Linter.LintMessage['suggestions']>[number]>;

function applyFix(code: string, suggestion: Readonly<Suggestion>): string {
    const { range, text } = suggestion.fix;
    return code.slice(0, range[0]) + text + code.slice(range[1]);
}

function assertSuggestedEdit(
    linter: Linter,
    config: Readonly<Linter.Config>,
    updated: string,
    expected: string
): void {
    assert.ok(updated.includes(expected), updated);
    assert.notStrictEqual(linter.verify(updated, config)[0]?.fatal, true);
}

export function checkSuggestionBoundary(
    rule: RuleName,
    code: string,
    snippet: string | null,
    extraConfig: Readonly<Linter.Config>
): void {
    const linter = new Linter();
    const config: Linter.Config = { plugins: { mocha: plugin }, rules: { [`mocha/${rule}`]: 'error' }, ...extraConfig };
    const messages = linter.verify(code, config);
    assert.strictEqual(messages[0]?.ruleId, `mocha/${rule}`);
    const suggestions = messages.flatMap(function (message) {
        return message.suggestions ?? [];
    });
    if (snippet === null) {
        assert.deepStrictEqual(suggestions, []);
    } else {
        assertSuggestedEdit(linter, config, applyFix(code, getLastOrThrow(suggestions)), snippet);
    }
}
