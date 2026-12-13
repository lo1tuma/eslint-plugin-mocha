import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, SourceCode } from 'eslint';
import { getInterface } from '../settings.ts';
import { expectNodeRange } from '../ast/node-location.ts';
import { type AnyFunction, getParentNode, isFunction } from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { type TraversableNode, visitWithoutNestedFunctions } from '../ast/visit-child-nodes.ts';
import { builtinNames } from '../mocha/descriptors.ts';
import {
    getMochaStatement,
    getStatementWithComments,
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

function getEntity(statement: Rule.Node) {
    if (
        statement.type !== 'ExpressionStatement' || statement.expression.type !== 'CallExpression' ||
        statement.expression.callee.type !== 'Identifier' || statement.expression.optional
    ) {
        return null;
    }

    const { callee, arguments: args } = statement.expression;
    const descriptor = builtinNames.find(function (entry) {
        return entry.path[0] === callee.name;
    });
    const callback = args.at(-1);
    if (
        descriptor === undefined || callback === undefined || !isFunction(callback) ||
        descriptor.type !== 'hook' && getMochaStatement(asRuleNode(statement.expression)) === null
    ) {
        return null;
    }

    return { statement, name: callee.name, descriptor, callback, args };
}

function canCombineHookBody(sourceCode: Readonly<SourceCode>, callback: Readonly<AnyFunction>): boolean {
    if (callback.params.length > 0 || callback.async === true || callback.body.type !== 'BlockStatement') {
        return false;
    }

    const excluded: TraversableNode[] = [];
    visitWithoutNestedFunctions(sourceCode, callback.body, function (node) {
        if (
            node.type === 'ThisExpression' || node.type === 'Super' || node.type === 'MetaProperty' ||
            node.type === 'Identifier' && (node.name === 'arguments' || node.name === 'eval') ||
            isFunction(node)
        ) {
            excluded.push(node);
        }
    });
    return excluded.length === 0 && callback.body.body.every(function (member) {
        return member.type === 'ExpressionStatement';
    });
}

export function suggestStructure(
    context: Readonly<Rule.RuleContext>,
    node: Rule.Node,
    kind: 'duplicate' | 'hookOrder' | 'mixed' | 'order',
    handled: WeakMap<Rule.Node, Set<string>>
): NonNullable<Rule.ReportDescriptor['suggest']> {
    const statement = getParentNode(node);
    const scope = getParentNode(statement);
    if (scope.type !== 'BlockStatement' && scope.type !== 'Program' || handled.get(scope)?.has(kind)) {
        return [];
    }

    const { sourceCode } = context;
    const direct = scope.body.map(function (member) {
        return getEntity(asRuleNode(member));
    });
    const index = scope.body.findIndex(function (member) {
        return Object.is(member, statement);
    });
    const current = direct[index];
    if (current == null) {
        return [];
    }

    let start = index;
    let end = index + 1;
    while (start > 0 && direct[start - 1] !== null) {
        start -= 1;
    }
    while (end < direct.length && direct[end] !== null) {
        end += 1;
    }

    const group = direct.slice(start, end).filter(function (entity) {
        return entity !== null;
    });
    const first = group[0];
    const last = group.at(-1);
    if (first === undefined || last === undefined) {
        return [];
    }

    if (
        group.some(function (entity) {
            return (findVariable(sourceCode.getScope(entity.statement), entity.name)?.defs.length ?? 0) > 0;
        })
    ) {
        return [];
    }

    const range: [number, number] = [
        expectNodeRange(first.statement)[0],
        expectNodeRange(last.statement)[1]
    ] as const;
    const replace = function (desc: string, value: string): NonNullable<Rule.ReportDescriptor['suggest']> {
        return [ {
            desc,
            fix(fixer) {
                return fixer.replaceTextRange(range, value);
            }
        } ];
    };

    let suggestions: NonNullable<Rule.ReportDescriptor['suggest']> = [];
    if (kind === 'mixed') {
        suggestions = suggestWrappingStatements(
            sourceCode,
            group
                .filter(function (entity) {
                    return entity.descriptor.type === 'testCase';
                })
                .map(function (entity) {
                    return entity.statement;
                }),
            getInterface(context.settings),
            'tests',
            'Group direct tests in a child suite.'
        );
    } else if (kind === 'duplicate') {
        const previous = direct[index - 1];
        if (
            previous?.name === current.name &&
            sourceCode.getCommentsBefore(current.statement).length === 0 &&
            sourceCode.getCommentsAfter(current.statement).length === 0 &&
            [ previous, current ].every(function (entity) {
                return entity.args.length === 1 && canCombineHookBody(sourceCode, entity.callback);
            })
        ) {
            const previousBody = sourceCode.getText(asRuleNode(previous.callback.body));
            const currentBody = sourceCode.getText(asRuleNode(current.callback.body));
            suggestions = [ {
                desc: 'Combine consecutive hooks.',
                fix(fixer) {
                    return [
                        fixer.replaceText(
                            asRuleNode(previous.callback.body),
                            `{\n${previousBody}\n${currentBody}\n}`
                        ),
                        fixer.remove(current.statement)
                    ];
                }
            } ];
        }
    } else {
        const phases = group.filter(function (entity) {
            return hookRanks[entity.name] !== undefined;
        });
        const orderedHooks = phases.toSorted(function (left, right) {
            return (hookRanks[left.name] ?? 0) - (hookRanks[right.name] ?? 0);
        });
        const entityRanks = { hook: 0, testCase: 1, suite: 2, config: 3 };
        const sorted = kind === 'hookOrder'
            ? group.map(function (entity) {
                return hookRanks[entity.name] === undefined ? entity : orderedHooks.shift() ?? entity;
            })
            : group.toSorted(function (left, right) {
                return entityRanks[left.descriptor.type] - entityRanks[right.descriptor.type];
            });
        if (
            sorted.some(function (entity, position) {
                return entity !== group[position];
            })
        ) {
            suggestions = replace(
                'Reorder Mocha declarations.',
                sorted
                    .map(function (entity) {
                        return sourceCode.text.slice(...getStatementWithComments(sourceCode, entity.statement));
                    })
                    .join('\n')
            );
        }
    }

    if (suggestions.length > 0) {
        const applied = handled.get(scope) ?? new Set<string>();
        applied.add(kind);
        handled.set(scope, applied);
    }
    return suggestions;
}
