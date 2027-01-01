import type { Rule, SourceCode } from 'eslint';
import { findCurrentValue } from '../ast/current-value.ts';
import { asRuleNode } from '../ast/rule-node.ts';

type NewExpression = Extract<Rule.Node, { readonly type: 'NewExpression'; }>;
type Class = Extract<Rule.Node, { readonly type: 'ClassDeclaration' | 'ClassExpression'; }>;
type ClassElement = Readonly<Class['body']['body'][number]>;
export type ClassMember = Exclude<ClassElement, { readonly type: 'StaticBlock'; }>;

const classTypes: ReadonlySet<string | undefined> = new Set([ 'ClassDeclaration', 'ClassExpression' ]);

function isClass(node: Readonly<Rule.Node> | null): node is Class {
    return classTypes.has(node?.type);
}

function hasValue(element: ClassElement): element is ClassMember {
    return element.type !== 'StaticBlock' && element.value !== null;
}

function getMembers(node: Readonly<Rule.Node> | null): readonly ClassMember[] {
    return isClass(node) ? node.body.body.filter(hasValue) : [];
}

function findCreatedClass(sourceCode: Readonly<SourceCode>, node: Readonly<NewExpression>): Rule.Node {
    const callee = asRuleNode(node.callee);
    return findCurrentValue(sourceCode, callee) ?? callee;
}

export function findAccessibleMembers(
    sourceCode: Readonly<SourceCode>,
    object: Readonly<Rule.Node> | null
): readonly ClassMember[] {
    const isInstance = object?.type === 'NewExpression';
    return getMembers(isInstance ? findCreatedClass(sourceCode, object) : object).filter(function (member) {
        return member.static !== isInstance;
    });
}

export function findMemberValues(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<Rule.Node>
): readonly Rule.Node[] {
    const members = isClass(node) ? getMembers(node) : findAccessibleMembers(sourceCode, node);
    return members.map(function (member) {
        return asRuleNode(member.value);
    });
}
