import type strictAssert from 'node:assert/strict';
import { isArrowToken } from '@eslint-community/eslint-utils';
import type { AST, Rule, Scope, SourceCode } from 'eslint';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import { type ArrowFunctionExpression, getParentNode, isArrowFunctionExpression } from '../ast/node-types.ts';

function extractSourceTextByRange(sourceCode: Readonly<SourceCode>, start: number, end: number): string {
    return sourceCode.text.slice(start, end).trim();
}

function requireArrowToken(token: Readonly<AST.Token> | null): Readonly<AST.Token> {
    const assert: typeof strictAssert = process.getBuiltinModule('node:assert/strict');
    assert.ok(token !== null, 'Expected a token in the arrow function.');

    return token;
}

type ArrowParameterRange = {
    readonly start: number;
    readonly end: number;
    readonly parenthesized: boolean;
};

function readArrowParameterRange(
    sourceCode: Readonly<SourceCode>,
    fn: Readonly<ArrowFunctionExpression>,
    arrow: Readonly<AST.Token>
): ArrowParameterRange {
    const firstToken = requireArrowToken(sourceCode.getFirstToken(fn));
    const lastToken = requireArrowToken(sourceCode.getTokenBefore(arrow));

    const firstParameterToken = fn.async === true
        ? requireArrowToken(sourceCode.getTokenAfter(firstToken))
        : firstToken;

    return {
        start: fn.async === true ? firstToken.range[1] : firstToken.range[0],
        end: lastToken.range[1],
        parenthesized: firstParameterToken.type === 'Punctuator'
    };
}

function formatFunctionHead(
    sourceCode: Readonly<SourceCode>,
    fn: Readonly<ArrowFunctionExpression>,
    arrow: Readonly<AST.Token>,
    triviaAfterArrow: string
): string {
    const parameterRange = readArrowParameterRange(sourceCode, fn, arrow);
    const params = extractSourceTextByRange(sourceCode, parameterRange.start, parameterRange.end);
    const beforeArrowComment = extractSourceTextByRange(sourceCode, parameterRange.end, arrow.range[0]);
    const afterArrowComment = triviaAfterArrow.trim();
    const paramsFullText = parameterRange.parenthesized
        ? `${params}${beforeArrowComment}${afterArrowComment}`
        : `(${params}${beforeArrowComment})${afterArrowComment}`;

    const functionKeyword = fn.async === true ? 'async function' : 'function';
    return `${functionKeyword}${paramsFullText} `;
}

type ArrowBody = {
    readonly arrow: Readonly<AST.Token>;
    readonly range: AST.Range;
    readonly start: number;
};

function readArrowBody(sourceCode: Readonly<SourceCode>, fn: Readonly<ArrowFunctionExpression>): ArrowBody {
    const arrow = requireArrowToken(sourceCode.getTokenBefore(fn.body, { filter: isArrowToken }));
    const { range } = fn;
    const assert: typeof strictAssert = process.getBuiltinModule('node:assert/strict');
    assert.ok(range !== undefined, 'Expected a source range for the arrow function.');
    const bodyToken = requireArrowToken(sourceCode.getTokenAfter(arrow));

    return { arrow, range, start: bodyToken.range[0] };
}

function fixArrowFunction(
    fixer: Rule.RuleFixer,
    sourceCode: Readonly<SourceCode>,
    fn: Readonly<ArrowFunctionExpression>
): Readonly<Rule.Fix> {
    const { arrow, range, start: bodyStart } = readArrowBody(sourceCode, fn);
    const triviaAfterArrow = sourceCode.text.slice(arrow.range[1], bodyStart);
    if (fn.body.type === 'BlockStatement') {
        const lastCommentIsLine = sourceCode.getTokenBefore(fn.body, { includeComments: true })?.type === 'Line';
        return fixer.replaceTextRange(
            [ range[0], bodyStart ],
            lastCommentIsLine
                ? formatFunctionHead(sourceCode, fn, arrow, '') + triviaAfterArrow.trimStart()
                : formatFunctionHead(sourceCode, fn, arrow, triviaAfterArrow)
        );
    }

    const bodyText = sourceCode.text.slice(bodyStart, range[1]);

    if (triviaAfterArrow.includes('//')) {
        return fixer.replaceTextRange(
            range,
            `${formatFunctionHead(sourceCode, fn, arrow, '')}{${
                triviaAfterArrow.replace(/^[ \t]+(?=\r?\n)/u, '')
            }return ${bodyText}; }`
        );
    }

    return fixer.replaceTextRange(
        range,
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
