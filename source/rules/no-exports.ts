import type { Rule } from 'eslint';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { expectNodeRange } from '../ast/node-location.ts';
import { getSeparatorAfterRemoval } from '../ast/statement-separator.ts';

type ExportNamedDeclarationNode = Readonly<Parameters<NonNullable<Rule.RuleListener['ExportNamedDeclaration']>>[0]>;
type ExportDefaultDeclarationNode = Readonly<Parameters<NonNullable<Rule.RuleListener['ExportDefaultDeclaration']>>[0]>;
type ExportAllDeclarationNode = Readonly<Parameters<NonNullable<Rule.RuleListener['ExportAllDeclaration']>>[0]>;
type ExportNode = ExportAllDeclarationNode | ExportDefaultDeclarationNode | ExportNamedDeclarationNode;
type ExportSuggestions = NonNullable<Rule.ReportDescriptor['suggest']>;
type DetectedExport = {
    readonly node: ExportNode;
    readonly suggest: ExportSuggestions;
};

const namedExportKeywordCount = 1;
const defaultExportKeywordCount = 2;

function suggestRemovingExportKeywords(
    sourceCode: Readonly<Rule.RuleContext['sourceCode']>,
    node: ExportNode,
    keywordCount: number
): ExportSuggestions {
    return [ {
        messageId: 'removeExportKeyword',
        fix(fixer) {
            return sourceCode.getFirstTokens(asRuleNode(node), keywordCount).map(function (token) {
                const [ start, end ] = token.range;
                const suffix = sourceCode.text.slice(end);
                const spaces = suffix.length - suffix.replace(/^[ \t]+/u, '').length;
                return fixer.removeRange([ start, end + spaces ]);
            });
        }
    } ];
}

function suggestForNamedExport(
    sourceCode: Readonly<Rule.RuleContext['sourceCode']>,
    node: ExportNamedDeclarationNode
): ExportSuggestions {
    if (node.declaration !== null) {
        return suggestRemovingExportKeywords(sourceCode, node, namedExportKeywordCount);
    }

    if (node.source === null && sourceCode.getCommentsInside(asRuleNode(node)).length === 0) {
        return [ {
            messageId: 'removeExportStatement',
            fix(fixer) {
                return fixer.replaceTextRange(
                    expectNodeRange(node),
                    getSeparatorAfterRemoval(sourceCode, asRuleNode(node))
                );
            }
        } ];
    }

    return [];
}

function isNamedDeclaration(declaration: Readonly<ExportDefaultDeclarationNode['declaration']>): boolean {
    return (declaration.type === 'ClassDeclaration' || declaration.type === 'FunctionDeclaration') &&
        declaration.id !== null;
}

function suggestForDefaultExport(
    sourceCode: Readonly<Rule.RuleContext['sourceCode']>,
    node: ExportDefaultDeclarationNode
): ExportSuggestions {
    return isNamedDeclaration(node.declaration)
        ? suggestRemovingExportKeywords(sourceCode, node, defaultExportKeywordCount)
        : [];
}

export const noExportsRule: Readonly<Rule.RuleModule> = {
    meta: {
        type: 'suggestion',
        docs: {
            description: 'Disallow exports from test files',
            recommended: true,
            url: 'https://github.com/lo1tuma/eslint-plugin-mocha/blob/main/documentation/rules/no-exports.md'
        },
        hasSuggestions: true,
        schema: [],
        messages: {
            unexpectedExport: 'Unexpected export from a test file',
            removeExportKeyword: 'Remove the export keyword',
            removeExportStatement: 'Remove this export statement'
        },
        languages: [ 'js/js' ]
    },
    create(context) {
        const { sourceCode } = context;
        const detectedExports: DetectedExport[] = [];
        let hasTestEntity = false;

        return createMochaVisitors(context, {
            'Program:exit'() {
                if (!hasTestEntity) {
                    return;
                }

                for (const { node, suggest } of detectedExports) {
                    context.report({ node, messageId: 'unexpectedExport', suggest });
                }
            },

            anyTestEntity() {
                hasTestEntity = true;
            },

            ExportNamedDeclaration(node) {
                detectedExports.push({ node, suggest: suggestForNamedExport(sourceCode, node) });
            },

            ExportDefaultDeclaration(node) {
                detectedExports.push({ node, suggest: suggestForDefaultExport(sourceCode, node) });
            },

            ExportAllDeclaration(node) {
                detectedExports.push({ node, suggest: [] });
            }
        });
    }
};
