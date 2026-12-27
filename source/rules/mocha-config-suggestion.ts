import type { Rule } from 'eslint';
import { type CallExpression, isLiteral } from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';

export const useConfiguredBound = 'Use the configured bound of {{bound}}.';

type Argument = Readonly<CallExpression['arguments'][number]>;

function isNumericLiteral(argument: Argument): boolean {
    const literal = argument.type === 'UnaryExpression' && argument.operator === '-' ? argument.argument : argument;
    return isLiteral(literal) && typeof literal.value === 'number';
}

export function suggestConfiguredBound(
    context: Readonly<Rule.RuleContext>,
    call: Readonly<CallExpression>,
    bound: number
): NonNullable<Rule.ReportDescriptor['suggest']> {
    if (!Number.isSafeInteger(bound) || bound < 0) {
        return [];
    }

    function isReplaceable(argument: Argument): boolean {
        return isNumericLiteral(argument) &&
            context.sourceCode.getCommentsInside(asRuleNode(argument)).length === 0;
    }

    return call.arguments.slice(0, 1).filter(isReplaceable).map(function (argument) {
        return {
            messageId: 'useConfiguredBound',
            data: { bound: String(bound) },
            fix(fixer) {
                return fixer.replaceText(asRuleNode(argument), String(bound));
            }
        };
    });
}
