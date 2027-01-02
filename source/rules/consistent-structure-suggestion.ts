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
import { expectNodeRange } from '../ast/node-location.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { type TraversableNode, visitWithoutNestedFunctions } from '../ast/visit-child-nodes.ts';
import { getLastOrThrow } from '../list.ts';
import { builtinNames } from '../mocha/descriptors.ts';
import {
    getMochaStatement,
    getStatementWithComments,
    getTakenOverSemicolon,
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
    if (!isCallExpression(node) || !isIdentifier(node.callee)) {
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

type SiblingRegistrations = {
    readonly preceding: readonly (Entity | null)[];
    readonly current: Entity;
    readonly following: readonly (Entity | null)[];
};

function takeUntilGap(entities: readonly (Entity | null)[]): readonly Entity[] {
    const contiguous: Entity[] = [];
    for (const entity of entities) {
        if (entity === null) {
            break;
        }
        contiguous.push(entity);
    }
    return contiguous;
}

function collectGroup(siblings: Readonly<SiblingRegistrations>): readonly Entity[] {
    const { preceding, current, following } = siblings;
    return [ ...takeUntilGap(preceding.toReversed()).toReversed(), current, ...takeUntilGap(following) ];
}

function suggestCombiningHooks(
    source: Readonly<SourceCode>,
    earlier: Readonly<Entity> | null | undefined,
    later: Readonly<Entity>
): Suggestions {
    if (
        earlier?.name !== later.name || source.getCommentsBefore(later.statement).length > 0 ||
        source.getCommentsAfter(later.statement).length > 0 || [ earlier, later ].some(function (entity) {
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
                fixer.insertTextAfter(
                    earlier.statement,
                    getTakenOverSemicolon(source, later.statement, earlier.statement)
                ),
                fixer.remove(later.statement)
            ];
        }
    } ];
}

function orderHooks(group: readonly Entity[]): readonly Entity[] {
    const phases = group.flatMap(function (entity) {
        const rank = hookRanks[entity.name];
        return rank === undefined ? [] : { entity, rank };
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

function orderEntities(group: readonly Entity[]): readonly Entity[] {
    return group.toSorted(function (left, right) {
        return entityRanks[left.kind] - entityRanks[right.kind];
    });
}

function getReorderedText(
    source: Readonly<SourceCode>,
    group: readonly Entity[],
    ordered: readonly Entity[]
): string {
    const last = getLastOrThrow(ordered).statement;
    const [ lastStart, end ] = getStatementWithComments(source, last);
    const [ , lastStatementEnd ] = expectNodeRange(last);
    const texts = ordered.slice(0, -1).map(function (entity) {
        return source.text.slice(...getStatementWithComments(source, entity.statement));
    });
    const lastText = source.text.slice(lastStart, lastStatementEnd) +
        getTakenOverSemicolon(source, getLastOrThrow(group).statement, last) +
        source.text.slice(lastStatementEnd, end);
    return [ ...texts, lastText ].join('\n') + getTrailingLineBreak(source, last, end);
}

function suggestReordering(
    source: Readonly<SourceCode>,
    group: readonly Entity[],
    ordered: readonly Entity[]
): Suggestions {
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
            return fixer.replaceTextRange([ start, end ], getReorderedText(source, group, ordered));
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

type SuggestForSiblings = (
    context: Readonly<Rule.RuleContext>,
    siblings: Readonly<SiblingRegistrations>
) => Suggestions;

const suggestByKind: Readonly<Record<SuggestionKind, SuggestForSiblings>> = {
    duplicate(context, { preceding, current }) {
        return suggestCombiningHooks(context.sourceCode, preceding.at(-1), current);
    },
    hookOrder(context, siblings) {
        const group = collectGroup(siblings);
        return suggestReordering(context.sourceCode, group, orderHooks(group));
    },
    mixed(context, siblings) {
        return suggestGrouping(context, collectGroup(siblings));
    },
    order(context, siblings) {
        const group = collectGroup(siblings);
        return suggestReordering(context.sourceCode, group, orderEntities(group));
    }
};

function rememberSuggestion(handled: WeakMap<Rule.Node, Set<string>>, scope: Rule.Node, kind: SuggestionKind): void {
    const applied = handled.get(scope) ?? new Set<string>();
    applied.add(kind);
    handled.set(scope, applied);
}

type StructureBody = Extract<Rule.Node, { readonly type: 'BlockStatement' | 'Program'; }>;

function getStructureBody(statement: Rule.Node): StructureBody | null {
    const scope = getParentNode(statement);
    return scope.type === 'BlockStatement' || scope.type === 'Program' ? scope : null;
}

function readSiblingRegistrations(
    source: Readonly<SourceCode>,
    scope: Readonly<StructureBody>,
    statement: Rule.Node
): SiblingRegistrations | null {
    const entities = scope.body.map(function (member) {
        return readRegistration(asRuleNode(member), source);
    });
    const index = scope.body.findIndex(function (member) {
        return Object.is(member, statement);
    });
    const current = readRegistration(statement, source);
    return current === null
        ? null
        : { preceding: entities.slice(0, index), current, following: entities.slice(index + 1) };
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

    const siblings = readSiblingRegistrations(context.sourceCode, scope, statement);
    const suggestions = siblings === null ? [] : suggestByKind[kind](context, siblings);
    if (suggestions.length > 0) {
        rememberSuggestion(handled, scope, kind);
    }
    return suggestions;
}
