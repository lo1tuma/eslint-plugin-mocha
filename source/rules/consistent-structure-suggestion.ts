import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, SourceCode } from 'eslint';
import { getInterface } from '../settings.ts';
import {
    type AnyFunction,
    getParentNode,
    isBlockStatement,
    isCallExpression,
    isFunction,
    isIdentifier
} from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { type TraversableNode, visitWithoutNestedFunctions } from '../ast/visit-child-nodes.ts';
import { getLastOrThrow } from '../list.ts';
import { builtinNames } from '../mocha/descriptors.ts';
import {
    getMochaStatement,
    getStatementWithComments,
    getTrailingLineBreak,
    suggestWrappingStatements
} from './mocha-structure-suggestion.ts';

const hookRanks: Readonly<Record<string, number>> = {
    before: 0,
    suiteSetup: 0,
    beforeEach: 1,
    setup: 1,
    afterEach: 2,
    teardown: 2,
    after: 3,
    suiteTeardown: 3
};

type SuggestionKind = 'duplicate' | 'hookOrder' | 'mixed' | 'order';
type Suggestions = NonNullable<Rule.ReportDescriptor['suggest']>;
type Entity = {
    readonly statement: Rule.Node;
    readonly name: string;
    readonly kind: typeof builtinNames[number]['type'];
    readonly callback: Readonly<AnyFunction>;
    readonly argumentCount: number;
};

type RegistrationCall = {
    readonly name: string;
    readonly callback: Readonly<AnyFunction>;
    readonly argumentCount: number;
    readonly node: Rule.Node;
};

function readCall(node: Rule.Node): RegistrationCall | null {
    if (!isCallExpression(node) || node.optional || !isIdentifier(node.callee)) {
        return null;
    }
    const callback = node.arguments.at(-1);
    return callback !== undefined && isFunction(callback)
        ? { name: node.callee.name, callback, argumentCount: node.arguments.length, node }
        : null;
}

function getBuiltinKind(name: string): Entity['kind'] | null {
    return builtinNames
        .find(function (entry) {
            return entry.path[0] === name;
        })
        ?.type ?? null;
}

function readBuiltinKind(source: Readonly<SourceCode>, call: Readonly<RegistrationCall>): Entity['kind'] | null {
    const { name, node } = call;
    const binding = findVariable(source.getScope(node), name);
    if (binding !== null && binding.defs.length > 0) {
        return null;
    }
    const kind = getBuiltinKind(name);
    if (kind === 'hook') {
        return kind;
    }
    return getMochaStatement(node) === null ? null : kind;
}

function readRegistration(statement: Rule.Node, source: Readonly<SourceCode>): Entity | null {
    const call = statement.type === 'ExpressionStatement' ? readCall(asRuleNode(statement.expression)) : null;
    if (call === null) {
        return null;
    }
    const kind = readBuiltinKind(source, call);
    return kind === null
        ? null
        : { statement, name: call.name, kind, callback: call.callback, argumentCount: call.argumentCount };
}

const hookContextSyntax = new Set([ 'ThisExpression', 'Super', 'MetaProperty' ]);

function usesHookContext(node: Readonly<TraversableNode>): boolean {
    return hookContextSyntax.has(node.type) || isFunction(node) ||
        isIdentifier(node) && (node.name === 'arguments' || node.name === 'eval');
}

function canCombineHookBody(sourceCode: Readonly<SourceCode>, callback: Readonly<AnyFunction>): boolean {
    if (callback.params.length > 0 || callback.async === true || !isBlockStatement(callback.body)) {
        return false;
    }

    const excluded: TraversableNode[] = [];
    visitWithoutNestedFunctions(sourceCode, callback.body, function (node) {
        if (usesHookContext(node)) {
            excluded.push(node);
        }
    });
    return excluded.length === 0 && callback.body.body.every(function (member) {
        return member.type === 'ExpressionStatement';
    });
}

function collectGroup(entities: readonly (Entity | null)[], index: number): readonly Entity[] {
    let start = index;
    let end = index + 1;
    while (start > 0 && entities[start - 1] !== null) {
        start -= 1;
    }
    while (end < entities.length && entities[end] !== null) {
        end += 1;
    }

    return entities.slice(start, end).filter(function (entity) {
        return entity !== null;
    });
}

function suggestCombiningHooks(
    source: Readonly<SourceCode>,
    earlier: Readonly<Entity> | null | undefined,
    later: Readonly<Entity>
): Suggestions {
    if (
        earlier?.name !== later.name || source.getCommentsBefore(later.statement).length > 0 ||
        source.getCommentsAfter(later.statement).length > 0
    ) {
        return [];
    }
    if (
        [ earlier, later ].some(function (entity) {
            return entity.argumentCount !== 1 || !canCombineHookBody(source, entity.callback);
        })
    ) {
        return [];
    }

    const earlierBody = asRuleNode(earlier.callback.body);
    const laterBody = asRuleNode(later.callback.body);
    return [ {
        desc: 'Combine consecutive hooks.',
        fix(fixer) {
            return [
                fixer.replaceText(
                    earlierBody,
                    `{
${source.getText(earlierBody)}
${source.getText(laterBody)}
}`
                ),
                fixer.remove(later.statement)
            ];
        }
    } ];
}

function orderHooks(group: readonly Entity[]): readonly Entity[] {
    const phases = group.flatMap(function (entity) {
        const rank = hookRanks[entity.name];
        return rank === undefined ? [] : [ { entity, rank } ];
    });
    const ordered = phases.toSorted(function (left, right) {
        return left.rank - right.rank;
    });
    let position = 0;
    return group.map(function (entity) {
        if (hookRanks[entity.name] === undefined) {
            return entity;
        }
        const { entity: next } = getLastOrThrow(ordered.slice(position, position + 1));
        position += 1;
        return next;
    });
}

const entityRanks = { hook: 0, testCase: 1, suite: 2, config: 3 };

function getReorderedText(source: Readonly<SourceCode>, ordered: readonly Entity[]): string {
    const last = getLastOrThrow(ordered).statement;
    const [ , end ] = getStatementWithComments(source, last);
    const text = ordered
        .map(function (entity) {
            return source.text.slice(...getStatementWithComments(source, entity.statement));
        })
        .join('\n');
    return text + getTrailingLineBreak(source, last, end);
}

function suggestReordering(
    source: Readonly<SourceCode>,
    group: readonly Entity[],
    hookOrder: boolean
): Suggestions {
    const ordered = hookOrder ? orderHooks(group) : group.toSorted(function (left, right) {
        return entityRanks[left.kind] - entityRanks[right.kind];
    });
    if (
        ordered.every(function (entity, index) {
            return entity === group[index];
        })
    ) {
        return [];
    }
    const first = getLastOrThrow(group.slice(0, 1));
    const last = getLastOrThrow(group);

    const [ start ] = getStatementWithComments(source, first.statement);
    const [ , end ] = getStatementWithComments(source, last.statement);
    return [ {
        desc: 'Reorder Mocha declarations.',
        fix(fixer) {
            return fixer.replaceTextRange([ start, end ], getReorderedText(source, ordered));
        }
    } ];
}

function suggestGrouping(
    context: Readonly<Rule.RuleContext>,
    group: readonly Entity[]
): Suggestions {
    const tests = group
        .filter(function (entity) {
            return entity.kind === 'testCase';
        })
        .map(function (entity) {
            return entity.statement;
        });
    return suggestWrappingStatements(
        context.sourceCode,
        tests,
        { interfaceName: getInterface(context.settings), title: 'tests', desc: 'Group direct tests in a child suite.' }
    );
}

function suggestForGroup(
    context: Readonly<Rule.RuleContext>,
    entities: readonly (Entity | null)[],
    index: number,
    kind: SuggestionKind
): Suggestions {
    const current = entities[index];
    if (current === undefined || current === null) {
        return [];
    }
    if (kind === 'duplicate') {
        return suggestCombiningHooks(context.sourceCode, entities[index - 1], current);
    }
    const group = collectGroup(entities, index);
    return kind === 'mixed' ?
        suggestGrouping(context, group) :
        suggestReordering(context.sourceCode, group, kind === 'hookOrder');
}

function rememberSuggestion(handled: WeakMap<Rule.Node, Set<string>>, scope: Rule.Node, kind: SuggestionKind): void {
    const applied = handled.get(scope) ?? new Set<string>();
    applied.add(kind);
    handled.set(scope, applied);
}

function getStructureBody(
    statement: Rule.Node
): Extract<Rule.Node, { readonly type: 'BlockStatement' | 'Program'; }> | null {
    const scope = getParentNode(statement);
    return scope.type === 'BlockStatement' || scope.type === 'Program' ? scope : null;
}

export function suggestStructure(
    context: Readonly<Rule.RuleContext>,
    node: Rule.Node,
    kind: SuggestionKind,
    handled: WeakMap<Rule.Node, Set<string>>
): Suggestions {
    const statement = getParentNode(node);
    const scope = getStructureBody(statement);
    if (scope === null || handled.get(scope)?.has(kind) === true) {
        return [];
    }

    const entities = scope.body.map(function (member) {
        return readRegistration(asRuleNode(member), context.sourceCode);
    });
    const index = scope.body.findIndex(function (member) {
        return Object.is(member, statement);
    });
    const suggestions = suggestForGroup(context, entities, index, kind);
    if (suggestions.length > 0) {
        rememberSuggestion(handled, scope, kind);
    }
    return suggestions;
}
