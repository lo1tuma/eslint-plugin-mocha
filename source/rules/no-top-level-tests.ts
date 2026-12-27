import type { Rule, Scope } from 'eslint';
import type { Program } from 'estree';
import { asRuleNode } from '../ast/rule-node.ts';
import { getInterface } from '../settings.ts';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import { getMochaStatement, suggestWrappingStatements } from './mocha-structure-suggestion.ts';

function isTopLevelScope(scope: Readonly<Scope.Scope>): boolean {
    return scope.type === 'global' || scope.type === 'module';
}

type TopLevelTest = { readonly node: Rule.Node; readonly statement: Rule.Node | null; };

function takeLeadingTests(
    statements: readonly Rule.Node[],
    testStatements: ReadonlySet<unknown>
): Rule.Node[] {
    const group: Rule.Node[] = [];
    for (const statement of statements) {
        if (!testStatements.has(statement)) {
            break;
        }
        group.push(statement);
    }
    return group;
}

function collectAdjacentTests(
    program: Readonly<Program>,
    testStatements: ReadonlySet<unknown>,
    first: Readonly<Rule.Node> | null
): Rule.Node[] {
    const position = program.body.findIndex(function (member) {
        return Object.is(member, first);
    });
    if (position === -1 || testStatements.has(program.body[position - 1])) {
        return [];
    }

    return takeLeadingTests(program.body.slice(position).map(asRuleNode), testStatements);
}

export const noTopLevelTestsRule: Readonly<Rule.RuleModule> = {
    meta: {
        type: 'suggestion',
        docs: {
            description: 'Disallow top-level tests',
            recommended: true,
            url: 'https://github.com/lo1tuma/eslint-plugin-mocha/blob/main/documentation/rules/no-top-level-tests.md'
        },
        hasSuggestions: true,
        schema: [],
        messages: {
            unexpectedTopLevelTest: 'Unexpected top-level mocha test.'
        },
        languages: [ 'js/js' ]
    },
    create(context) {
        const tests: TopLevelTest[] = [];
        return createMochaVisitors(context, {
            testCase(visitorContext) {
                const scope = context.sourceCode.getScope(visitorContext.node);

                if (isTopLevelScope(scope)) {
                    tests.push({
                        node: visitorContext.node,
                        statement: getMochaStatement(visitorContext.node)
                    });
                }
            },
            'Program:exit'(program) {
                const testStatements = new Set(tests.map(function (test) {
                    return test.statement;
                }));
                for (const test of tests) {
                    const group = collectAdjacentTests(program, testStatements, test.statement);
                    context.report({
                        node: test.node,
                        messageId: 'unexpectedTopLevelTest',
                        suggest: suggestWrappingStatements(
                            context.sourceCode,
                            group,
                            {
                                interfaceName: getInterface(context.settings),
                                title: 'tests',
                                desc: 'Wrap these tests in a suite.'
                            }
                        )
                    });
                }
            }
        });
    }
};
