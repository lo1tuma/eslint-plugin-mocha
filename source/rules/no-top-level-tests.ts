import type { Rule, Scope } from 'eslint';
import { getInterface } from '../settings.ts';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import { getMochaStatement, suggestWrappingStatements } from './mocha-structure-suggestion.ts';

function isTopLevelScope(scope: Readonly<Scope.Scope>): boolean {
    return scope.type === 'global' || scope.type === 'module';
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
        const tests: {
            readonly node: Rule.Node;
            readonly statement: Rule.Node | null;
        }[] = [];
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
                    const position = program.body.findIndex(function (member) {
                        return Object.is(member, test.statement);
                    });
                    const previous = tests[index - 1];
                    const group: Rule.Node[] = [];
                    if (
                        position !== -1 &&
                        (previous === undefined || !Object.is(previous.statement, program.body[position - 1]))
                    ) {
                        for (const candidate of tests.slice(index)) {
                            if (
                                candidate.statement === null ||
                                !Object.is(candidate.statement, program.body[position + group.length])
                            ) {
                                break;
                            }
                            group.push(candidate.statement);
                        }
                    }

                    context.report({
                        node: test.node,
                        messageId: 'unexpectedTopLevelTest',
                        suggest: suggestWrappingStatements(
                            context.sourceCode,
                            group,
                            getInterface(context.settings),
                            'tests',
                            'Wrap these tests in a suite.'
                        )
                    });
                }
            }
        });
    }
};
