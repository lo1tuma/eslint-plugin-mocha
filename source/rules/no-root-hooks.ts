import type { Rule, SourceCode } from 'eslint';
import { getFunctionExpressionLastArgument } from '../ast/function-expression-arguments.ts';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import { expectNodeRange } from '../ast/node-location.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { getReferencesInRange, isWithinRange, retainsReferenceBinding } from '../ast/scoped-references.ts';
import {
    type BlockStatement,
    expectCallExpression,
    getParentNode,
    isBlockStatement,
    type Program
} from '../ast/node-types.ts';
import { getLastOrThrow } from '../list.ts';
import { builtinNames } from '../mocha/descriptors.ts';
import {
    getMochaStatement,
    getStatementWithComments,
    insertSetupAfterDirectives
} from './mocha-structure-suggestion.ts';

type RootHook = {
    readonly node: Rule.Node;
    readonly name: string;
};

function hasOnlyExpressions(body: readonly { readonly type: string; }[]): boolean {
    return body.every(function (member) {
        return member.type === 'ExpressionStatement';
    });
}

function getSuiteBody(suite: Readonly<Rule.Node>): BlockStatement | null {
    const callback = getFunctionExpressionLastArgument(expectCallExpression(suite));
    if (callback === undefined || callback.params.length > 0) {
        return null;
    }

    const body = asRuleNode(callback.body);
    return isBlockStatement(body) && hasOnlyExpressions(body.body) ? body : null;
}

function isBuiltinRootHook(hook: Readonly<RootHook>): boolean {
    return builtinNames.some(function (entry) {
        return entry.type === 'hook' && hook.name === `${entry.path[0]}()`;
    });
}

function collectRootStatements(
    program: Readonly<Program>,
    hooks: readonly RootHook[],
    suite: Readonly<Rule.Node>
): readonly Rule.Node[] {
    if (!hooks.every(isBuiltinRootHook)) {
        return [];
    }

    const statements = hooks.map(function (hook) {
        return getParentNode(hook.node);
    });
    const start = program.body.findIndex(function (member) {
        return Object.is(member, statements[0]);
    });
    const contiguous = [ ...statements, getMochaStatement(suite) ].every(function (statement, index) {
        return Object.is(program.body[start + index], statement);
    });
    return contiguous ? statements : [];
}

function retainsHookBindings(sourceCode: Readonly<SourceCode>, statement: Rule.Node, body: Rule.Node): boolean {
    const range = expectNodeRange(statement);
    return getReferencesInRange(sourceCode, range).every(function (reference) {
        return reference.resolved?.identifiers.some(function (identifier) {
            return isWithinRange(identifier, range);
        }) === true || retainsReferenceBinding(sourceCode, reference, body);
    });
}

function suggestScopingRootHooks(
    sourceCode: Readonly<SourceCode>,
    program: Readonly<Program>,
    hooks: readonly RootHook[],
    suite: Readonly<Rule.Node>
): NonNullable<Rule.ReportDescriptor['suggest']> {
    const body = getSuiteBody(suite);
    const statements = collectRootStatements(program, hooks, suite);
    if (
        body === null || statements.length === 0 || statements.some(function (statement) {
            return !retainsHookBindings(sourceCode, statement, body);
        })
    ) {
        return [];
    }

    const ranges = statements.map(function (statement) {
        return getStatementWithComments(sourceCode, statement);
    });
    const text = ranges
        .map(function (range) {
            return sourceCode.text.slice(...range);
        })
        .join('\n');
    return [ {
        messageId: 'scopeRootHooks',
        fix(fixer) {
            return [
                ...ranges.map(function (range) {
                    return fixer.removeRange(range);
                }),
                insertSetupAfterDirectives(sourceCode, fixer, body, text)
            ];
        }
    } ];
}

export const noRootHooksRule: Readonly<Rule.RuleModule> = {
    meta: {
        type: 'problem',
        docs: {
            description: 'Disallow root hooks',
            recommended: false,
            url: 'https://github.com/lo1tuma/eslint-plugin-mocha/blob/main/documentation/rules/no-root-hooks.md'
        },
        hasSuggestions: true,
        schema: [],
        messages: {
            unexpectedRootHook: 'Unexpected use of Mocha `{{name}}` hook outside of a test suite',
            scopeRootHooks: 'Scope these hooks to this file’s suite.'
        },
        languages: [ 'js/js' ]
    },
    create(context) {
        let suiteDepth = 0;
        const rootHooks: RootHook[] = [];
        const rootSuites: Rule.Node[] = [];
        let rootTests = false;

        return createMochaVisitors(context, {
            hook({ node, name }) {
                if (suiteDepth === 0) {
                    rootHooks.push({ node, name });
                }
            },
            testCase() {
                rootTests = rootTests || suiteDepth === 0;
            },
            suite({ node }) {
                if (suiteDepth === 0) {
                    rootSuites.push(node);
                }
                suiteDepth += 1;
            },
            'suite:exit'() {
                suiteDepth -= 1;
            },
            'Program:exit'(program) {
                const suggestions = rootTests || rootSuites.length !== 1 ?
                    [] :
                    suggestScopingRootHooks(context.sourceCode, program, rootHooks, getLastOrThrow(rootSuites));
                for (const [ index, hook ] of rootHooks.entries()) {
                    context.report({
                        node: hook.node,
                        messageId: 'unexpectedRootHook',
                        data: { name: hook.name },
                        suggest: index === 0 ? suggestions : []
                    });
                }
            }
        });
    }
};
