import type { Rule, SourceCode } from 'eslint';
import type { MemberExpression } from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { getLastOrThrow } from '../list.ts';

function removeBracketProperty(
    sourceCode: Readonly<SourceCode>,
    fixer: Rule.RuleFixer,
    property: Rule.Node
): Rule.Fix[] | null {
    const opening = sourceCode.getTokenBefore(property);
    const closing = sourceCode.getTokenAfter(property);
    if (opening?.value !== '[' || closing?.value !== ']' || property.type !== 'Literal') {
        return null;
    }

    return [ fixer.remove(opening), fixer.remove(property), fixer.remove(closing) ];
}

export function removeMochaModifier(
    sourceCode: Readonly<SourceCode>,
    fixer: Rule.RuleFixer,
    callee: Readonly<MemberExpression>
): Rule.Fix[] | null {
    if (callee.optional) {
        return null;
    }

    const property = asRuleNode(callee.property);
    if (callee.computed) {
        return removeBracketProperty(sourceCode, fixer, property);
    }

    const dot = getLastOrThrow(sourceCode.getTokensBefore(property, 1));
    return [ fixer.remove(dot), fixer.remove(property) ];
}
