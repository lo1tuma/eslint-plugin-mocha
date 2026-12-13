import type { Rule, Scope } from 'eslint';
import type { Program } from 'estree';
import { getInterface } from '../settings.ts';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import { getMochaStatement, suggestWrappingStatements } from './mocha-structure-suggestion.ts';

function isTopLevelScope(scope: Readonly<Scope.Scope>): boolean {
    return scope.type === 'global' || scope.type === 'module';
}

type TopLevelTest = { readonly node: Rule.Node; readonly statement: Rule.Node | null; };

function takeAdjacentTests(program: Readonly<Program>, tests: readonly TopLevelTest[], position: number): Rule.Node[] {
    const group: Rule.Node[] = [];
    for (const candidate of tests) {
        if (candidate.statement === null || !Object.is(candidate.statement, program.body[position + group.length])) {
            break;
        }
        group.push(candidate.statement);
    }
    return group;
}

function collectAdjacentTests(
    program: Readonly<Program>,
    tests: readonly TopLevelTest[],
    index: number
): Rule.Node[] {
    const position = program.body.findIndex(function (member) {
        return Object.is(member, tests[index]?.statement);
    });
    const previous = tests[index - 1];
    if (position === -1 || previous !== undefined && Object.is(previous.statement, program.body[position - 1])) {
        return [];
    }

    return takeAdjacentTests(program, tests.slice(index), position);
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
                for (const [ index, test ] of tests.entries()) {
                    const group = collectAdjacentTests(program, tests, index);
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
