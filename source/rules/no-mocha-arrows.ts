/* eslint-disable @typescript-eslint/no-non-null-assertion -- needed */
import { isArrowToken } from '@eslint-community/eslint-utils';
import type { AST, Rule, Scope, SourceCode } from 'eslint';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import { type ArrowFunctionExpression, getParentNode, isArrowFunctionExpression } from '../ast/node-types.ts';

function extractSourceTextByRange(sourceCode: Readonly<SourceCode>, start: number, end: number): string {
    return sourceCode.text.slice(start, end).trim();
}

// eslint-disable-next-line max-statements -- we need to refactor this function to reduce complexity
function formatFunctionHead(
    sourceCode: Readonly<SourceCode>,
    fn: Readonly<ArrowFunctionExpression>,
    arrow: Readonly<AST.Token>,
    triviaAfterArrow: string
): string {
    const beforeArrowToken = sourceCode.getTokenBefore(arrow);
    let firstToken = sourceCode.getFirstToken(fn);

    let functionKeyword = 'function';
    let params = extractSourceTextByRange(
        sourceCode,
        firstToken!.range[0],
        beforeArrowToken!.range[1]
    );
    if (fn.async === true) {
        // When 'async' specified strip the token from the params text
        // and prepend it to the function keyword
        params = params.slice(firstToken!.range[1] - firstToken!.range[0]).trim();
        functionKeyword = 'async function';

        // Advance firstToken pointer
        firstToken = sourceCode.getTokenAfter(firstToken!);
    }

    const beforeArrowComment = extractSourceTextByRange(
        sourceCode,
        beforeArrowToken!.range[1],
        arrow.range[0]
    );
    const afterArrowComment = triviaAfterArrow.trim();
    const paramsFullText = firstToken!.type === 'Punctuator'
        ? `${params}${beforeArrowComment}${afterArrowComment}`
        : `(${params}${beforeArrowComment})${afterArrowComment}`;

    return `${functionKeyword}${paramsFullText} `;
}

function fixArrowFunction(
    fixer: Rule.RuleFixer,
    sourceCode: Readonly<SourceCode>,
    fn: Readonly<ArrowFunctionExpression>
): Readonly<Rule.Fix> {
    const arrow = sourceCode.getTokenBefore(fn.body, { filter: isArrowToken })!;
    const bodyStart = sourceCode.getTokenAfter(arrow)!.range[0];
    const triviaAfterArrow = sourceCode.text.slice(arrow.range[1], bodyStart);
    if (fn.body.type === 'BlockStatement') {
        const lastCommentIsLine = sourceCode.getTokenBefore(fn.body, { includeComments: true })?.type === 'Line';
        return fixer.replaceTextRange(
            [ fn.range![0], bodyStart ],
            lastCommentIsLine
                ? formatFunctionHead(sourceCode, fn, arrow, '') + triviaAfterArrow.trimStart()
                : formatFunctionHead(sourceCode, fn, arrow, triviaAfterArrow)
        );
    }

    const bodyText = sourceCode.text.slice(bodyStart, fn.range![1]);

    if (triviaAfterArrow.includes('//')) {
        return fixer.replaceTextRange(
            fn.range!,
            `${formatFunctionHead(sourceCode, fn, arrow, '')}{${
                triviaAfterArrow.replace(/^[ \t]+(?=\r?\n)/u, '')
            }return ${bodyText}; }`
        );
    }

    return fixer.replaceTextRange(
        fn.range!,
        `${formatFunctionHead(sourceCode, fn, arrow, triviaAfterArrow)}{ return ${bodyText}; }`
    );
}

export const noMochaArrowsRule: Readonly<Rule.RuleModule> = {
    meta: {
        type: 'suggestion',
        docs: {
            description: 'Disallow arrow functions as arguments to mocha functions',
            recommended: true,
            url: 'https://github.com/lo1tuma/eslint-plugin-mocha/blob/main/documentation/rules/no-mocha-arrows.md'
        },
        fixable: 'code',
        schema: [],
        messages: {
            unexpectedArrowFunction: 'Do not pass arrow functions to {{name}}'
        },
        languages: [ 'js/js' ]
    },
    create(context) {
        const { sourceCode } = context;
        const arrowsUsingLexicalBindings = new WeakSet<Scope.Scope['block']>();

        function recordLexicalBinding(node: Readonly<Rule.Node>): void {
            let scope: Scope.Scope | undefined = sourceCode.getScope(node).variableScope;
            while (scope?.type === 'function' && scope.block.type === 'ArrowFunctionExpression') {
                arrowsUsingLexicalBindings.add(scope.block);
                scope = scope.upper?.variableScope;
            }
        }

        return createMochaVisitors(context, {
            CallExpression(node) {
                if (!node.optional && node.callee.type === 'Identifier' && node.callee.name === 'eval') {
                    recordLexicalBinding(node);
                }
            },
            Super: recordLexicalBinding,
            ThisExpression: recordLexicalBinding,
            MetaProperty(node) {
                if (node.meta.name === 'new') {
                    recordLexicalBinding(node);
                }
            },
            'anyTestEntityCallback:exit'(visitorContext) {
                const { node } = visitorContext;
                if (isArrowFunctionExpression(node)) {
                    context.report({
                        node: getParentNode(visitorContext.node),
                        messageId: 'unexpectedArrowFunction',
                        data: { name: visitorContext.name },
                        fix(fixer) {
                            const usesOuterArguments = sourceCode.getScope(node).through.some(function (reference) {
                                return reference.identifier.name === 'arguments';
                            });

                            return usesOuterArguments || arrowsUsingLexicalBindings.has(node)
                                ? null
                                : fixArrowFunction(fixer, sourceCode, node);
                        }
                    });
                }
            }
        });
    }
};
