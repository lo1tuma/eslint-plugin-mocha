import type { Rule } from 'eslint';
import { createMochaVisitors, type VisitorContext } from '../ast/mocha-visitors.ts';
import { expectCallExpression, isMemberExpression } from '../ast/node-types.ts';

import { removeMochaModifier } from './remove-mocha-modifier.ts';

export const noExclusiveTestsRule: Readonly<Rule.RuleModule> = {
    meta: {
        type: 'problem',
        docs: {
            description: 'Disallow exclusive tests',
            recommended: true,
            url: 'https://github.com/lo1tuma/eslint-plugin-mocha/blob/main/documentation/rules/no-exclusive-tests.md'
        },
        hasSuggestions: true,
        schema: [],
        messages: {
            unexpectedExclusiveTest: 'Unexpected exclusive mocha test.',
            removeExclusiveModifier: 'Remove the exclusive modifier from this Mocha call.'
        },
        languages: [ 'js/js' ]
    },
    create(context) {
        const { sourceCode } = context;

        function checkPresenceOfExclusiveModifier(visitorContext: Readonly<VisitorContext>): void {
            if (visitorContext.modifier !== 'exclusive') {
                return;
            }

            const { callee } = expectCallExpression(visitorContext.node);
            if (!isMemberExpression(callee)) {
                context.report({ node: callee, messageId: 'unexpectedExclusiveTest' });
                return;
            }

            context.report({
                node: callee.property,
                messageId: 'unexpectedExclusiveTest',
                suggest: [ {
                    messageId: 'removeExclusiveModifier',
                    fix(fixer) {
                        return removeMochaModifier(sourceCode, fixer, callee);
                    }
                } ]
            });
        }

        return createMochaVisitors(context, {
            suiteOrTestCase: checkPresenceOfExclusiveModifier
        });
    }
};
