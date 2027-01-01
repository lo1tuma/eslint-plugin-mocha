import type { Rule, SourceCode } from 'eslint';
import { findCurrentValue } from './current-value.ts';
import { getParentNode } from './node-types.ts';
import { asRuleNode } from './rule-node.ts';
import { getStaticPropertyName } from './static-property-name.ts';

type Class = Extract<Rule.Node, { readonly type: 'ClassDeclaration' | 'ClassExpression'; }>;
type ClassElement = Readonly<Class['body']['body'][number]>;
export type ClassMember = Exclude<ClassElement, { readonly type: 'StaticBlock'; }>;
type Receiver = { readonly classNode: Rule.Node | null; readonly isInstance: boolean; };

const classTypes: ReadonlySet<string | undefined> = new Set([ 'ClassDeclaration', 'ClassExpression' ]);
const memberTypes: ReadonlySet<string> = new Set([ 'MethodDefinition', 'PropertyDefinition' ]);
const thisOwnerTypes: ReadonlySet<string> = new Set([ 'FunctionDeclaration', 'FunctionExpression' ]);

export function isClass(node: Readonly<Rule.Node> | null): node is Class {
    return classTypes.has(node?.type);
}

function isMember(element: Readonly<ClassElement | Rule.Node>): element is ClassMember {
    return memberTypes.has(element.type);
}

function isField(member: ClassMember): boolean {
    return member.type === 'PropertyDefinition';
}

function resolveClass(sourceCode: Readonly<SourceCode>, node: Readonly<Rule.Node>): Rule.Node {
    return findCurrentValue(sourceCode, node) ?? node;
}

function findSuperclass(sourceCode: Readonly<SourceCode>, node: Readonly<Class>): Rule.Node | null {
    const superclass = node.superClass ?? null;
    return superclass === null ? null : resolveClass(sourceCode, asRuleNode(superclass));
}

function findClassHierarchy(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<Rule.Node> | null,
    subclasses: readonly Class[]
): readonly Class[] {
    return isClass(node) && !subclasses.includes(node)
        ? findClassHierarchy(sourceCode, findSuperclass(sourceCode, node), [ ...subclasses, node ])
        : subclasses;
}

function putFieldsFirst(members: readonly ClassMember[]): readonly ClassMember[] {
    return Array.from(new Set([ ...members.filter(isField), ...members ]));
}

function dropHiddenMembers(
    sourceCode: Readonly<SourceCode>,
    members: readonly ClassMember[]
): readonly ClassMember[] {
    const names = members.map(function (member) {
        return getStaticPropertyName(sourceCode, member);
    });
    return members.filter(function (_member, index) {
        const name = names[index];
        return name === undefined || names.indexOf(name) === index;
    });
}

function getReceiverMembers(
    sourceCode: Readonly<SourceCode>,
    receiver: Receiver
): readonly ClassMember[] {
    const { classNode, isInstance } = receiver;
    const membersByClass = findClassHierarchy(sourceCode, classNode, []).map(function (node) {
        return node.body.body.filter(isMember).toReversed().filter(function (member) {
            return member.static !== isInstance;
        });
    });
    const members = isInstance ? putFieldsFirst(membersByClass.flat()) : membersByClass.flatMap(putFieldsFirst);
    return dropHiddenMembers(sourceCode, members).filter(function (member) {
        return member.value !== null;
    });
}

function findThisMember(node: Readonly<Rule.Node>): ClassMember | null {
    const parent = getParentNode(node);
    if (isMember(parent) && Object.is(parent.value, node)) {
        return parent;
    }
    return thisOwnerTypes.has(node.type) || parent.type === 'Program' ? null : findThisMember(parent);
}

function findThisReceiver(node: Readonly<Rule.Node>): Receiver | null {
    const member = findThisMember(node);
    return member === null
        ? null
        : { classNode: getParentNode(getParentNode(asRuleNode(member))), isInstance: !member.static };
}

function findSuperReceiver(sourceCode: Readonly<SourceCode>, node: Readonly<Rule.Node>): Receiver | null {
    const receiver = findThisReceiver(node);
    if (receiver === null) {
        return null;
    }
    const [ , parentClass = null ] = findClassHierarchy(sourceCode, receiver.classNode, []);
    return { classNode: parentClass, isInstance: receiver.isInstance };
}

function findReceiver(sourceCode: Readonly<SourceCode>, object: Readonly<Rule.Node>): Receiver | null {
    if (object.type === 'NewExpression') {
        return { classNode: resolveClass(sourceCode, asRuleNode(object.callee)), isInstance: true };
    }
    if (object.type === 'ThisExpression') {
        return findThisReceiver(object);
    }
    return object.type === 'Super'
        ? findSuperReceiver(sourceCode, object)
        : { classNode: object, isInstance: false };
}

export function findAccessibleMembers(
    sourceCode: Readonly<SourceCode>,
    object: Readonly<Rule.Node> | null
): readonly ClassMember[] {
    const receiver = object === null ? null : findReceiver(sourceCode, object);
    return receiver === null ? [] : getReceiverMembers(sourceCode, receiver);
}

export function findAccessibleFields(
    sourceCode: Readonly<SourceCode>,
    object: Readonly<Rule.Node>
): readonly ClassMember[] {
    return findAccessibleMembers(sourceCode, object).filter(isField);
}

export function findMemberValues(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<Rule.Node>
): readonly Rule.Node[] {
    const createdMembers = getReceiverMembers(sourceCode, { classNode: node, isInstance: true });
    return [ ...findAccessibleMembers(sourceCode, node), ...createdMembers ].map(function (member) {
        return asRuleNode(member.value);
    });
}
