import type { Rule } from 'eslint';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import type { AnyFunction } from '../ast/node-types.ts';
import { removeAsyncKeyword } from './async-keyword.ts';

function isAsyncFunction(node: Readonly<Rule.Node>): node is AnyFunction {
    return (node.type === 'FunctionExpression' ||
        node.type === 'ArrowFunctionExpression') &&
        node.async === true;
}

export const noAsyncSuiteRule: Readonly<Rule.RuleModule> = {
    meta: {
        type: 'problem',
        docs: {
            description: 'Disallow async functions passed to a suite',
            recommended: true,
            url: 'https://github.com/lo1tuma/eslint-plugin-mocha/blob/main/documentation/rules/no-async-suite.md'
        },
        fixable: 'code',
        schema: [],
        messages: {
            unexpectedAsyncSuite: 'Unexpected async function in {{name}}'
        },
        languages: [ 'js/js' ]
    },
    create(context) {
        const { sourceCode } = context;

        return createMochaVisitors(context, {
            suiteCallback(visitorContext) {
                const { node } = visitorContext;

                if (isAsyncFunction(node)) {
                    context.report({
                        node,
                        messageId: 'unexpectedAsyncSuite',
                        data: { name: visitorContext.name },
                        fix(fixer) {
                            return removeAsyncKeyword(sourceCode, fixer, node);
                        }
                    });
                }
            }
        });
    }
};
