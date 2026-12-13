import type { Rule } from 'eslint';
import type { CallExpression } from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';

export const useConfiguredBound = 'Use the configured bound of {{bound}}.';

function isNumericLiteral(argument: Readonly<CallExpression['arguments'][number]>): boolean {
    const literal = argument.type === 'UnaryExpression' && argument.operator === '-' ? argument.argument : argument;
    return literal.type === 'Literal' && typeof literal.value === 'number';
}

export function suggestConfiguredBound(
    context: Readonly<Rule.RuleContext>,
    call: Readonly<CallExpression>,
    bound: number
): NonNullable<Rule.ReportDescriptor['suggest']> {
    const [ argument ] = call.arguments;
    if (argument === undefined || !Number.isSafeInteger(bound) || bound < 0) {
        return [];
    }

    if (!isNumericLiteral(argument) || context.sourceCode.getCommentsInside(asRuleNode(argument)).length > 0) {
        return [];
    }

    return [ {
        messageId: 'useConfiguredBound',
        data: { bound: String(bound) },
        fix(fixer) {
            return fixer.replaceText(asRuleNode(argument), String(bound));
        }
    } ];
}
