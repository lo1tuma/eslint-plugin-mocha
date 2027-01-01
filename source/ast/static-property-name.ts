import { getStringIfConstant } from '@eslint-community/eslint-utils';
import type { Rule, SourceCode } from 'eslint';
import { asRuleNode } from './rule-node.ts';

type MemberExpressionNode = Readonly<Parameters<Exclude<Rule.RuleListener['MemberExpression'], undefined>>[0]>;
type PropertyDefinitionNode = Readonly<Parameters<Exclude<Rule.RuleListener['PropertyDefinition'], undefined>>[0]>;
export type MemberExpressionLike = Readonly<Pick<MemberExpressionNode, 'computed' | 'object' | 'property' | 'type'>>;
type PropertyLike = Readonly<Pick<PropertyDefinitionNode, 'computed' | 'key'>> & {
    readonly type: 'MethodDefinition' | 'Property' | 'PropertyDefinition';
};
type PropertyKeyNode = Readonly<MemberExpressionLike['property']>;

function getPropertyNode(node: MemberExpressionLike | PropertyLike): PropertyKeyNode {
    if (node.type === 'MemberExpression') {
        return node.property;
    }

    return node.key;
}

function getComputedPropertyName(
    sourceCode: Readonly<SourceCode>,
    node: MemberExpressionLike | PropertyLike
): string | undefined {
    return getStringIfConstant(asRuleNode(getPropertyNode(node)), sourceCode.getScope(asRuleNode(node))) ?? undefined;
}

function getNamedPropertyName(node: MemberExpressionLike | PropertyLike): string | undefined {
    const keyNode = getPropertyNode(node);

    if (keyNode.type === 'Identifier') {
        return keyNode.name;
    }
    if (keyNode.type === 'PrivateIdentifier') {
        return `#${keyNode.name}`;
    }
    if (keyNode.type === 'Literal' && keyNode.value !== null) {
        return String(keyNode.value);
    }

    return undefined;
}

export function getStaticPropertyName(
    sourceCode: Readonly<SourceCode>,
    node: MemberExpressionLike | PropertyLike
): string | undefined {
    return node.computed
        ? getComputedPropertyName(sourceCode, node)
        : getNamedPropertyName(node);
}
