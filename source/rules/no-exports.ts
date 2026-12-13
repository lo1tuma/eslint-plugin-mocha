import type { Rule } from 'eslint';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { expectNodeRange } from '../ast/node-location.ts';

type ExportNamedDeclarationNode = Readonly<Parameters<NonNullable<Rule.RuleListener['ExportNamedDeclaration']>>[0]>;
type ExportDefaultDeclarationNode = Readonly<Parameters<NonNullable<Rule.RuleListener['ExportDefaultDeclaration']>>[0]>;
type ExportAllDeclarationNode = Readonly<Parameters<NonNullable<Rule.RuleListener['ExportAllDeclaration']>>[0]>;
type ImmutableExportNode<T> = { readonly [Key in keyof T]: T[Key]; };
type ExportNode = ImmutableExportNode<
    ExportAllDeclarationNode | ExportDefaultDeclarationNode | ExportNamedDeclarationNode
>;
type NamedExportWithDeclaration = ImmutableExportNode<
    ExportNamedDeclarationNode & {
        readonly declaration: Exclude<ExportNamedDeclarationNode['declaration'], null | undefined>;
    }
>;
type DefaultExportWithNamedDeclaration = ImmutableExportNode<
    ExportDefaultDeclarationNode & {
        readonly declaration: {
            readonly id: Readonly<Record<string, unknown>>;
            readonly range?: Readonly<Rule.Node['range']>;
            readonly type: 'ClassDeclaration' | 'FunctionDeclaration';
        };
    }
>;
type ExportSuggestion = Readonly<NonNullable<Rule.ReportDescriptor['suggest']>[number]>;

function isNamedExportWithDeclaration(node: Readonly<ExportNode>): node is Readonly<NamedExportWithDeclaration> {
    return node.type === 'ExportNamedDeclaration' && node.declaration !== null;
}

function isNamedDefaultExportDeclaration(
    node: Readonly<ExportNode>
): node is Readonly<DefaultExportWithNamedDeclaration> {
    return node.type === 'ExportDefaultDeclaration' &&
        (node.declaration.type === 'ClassDeclaration' || node.declaration.type === 'FunctionDeclaration') &&
        node.declaration.id !== null;
}

function isLocalNamedExportList(node: Readonly<ExportNode>): node is Readonly<ExportNamedDeclarationNode> {
    return node.type === 'ExportNamedDeclaration' &&
        node.source === null;
}

function removeExportKeywords(
    sourceCode: Readonly<Rule.RuleContext['sourceCode']>,
    fixer: Rule.RuleFixer,
    node: Readonly<ExportNode>
): readonly Rule.Fix[] {
    const defaultExportKeywords = 2;
    const numberOfExportKeywords = node.type === 'ExportDefaultDeclaration' ? defaultExportKeywords : 1;
    const tokens = sourceCode.getFirstTokens(asRuleNode(node), numberOfExportKeywords);
    return tokens.map(function (token) {
        const [ start, end ] = token.range;
        const suffix = sourceCode.text.slice(end);
        const spaces = suffix.length - suffix.replace(/^[ \t]*/u, '').length;
        return fixer.removeRange([ start, end + spaces ]);
    });
}

function createExportSuggestions(
    sourceCode: Readonly<Rule.RuleContext['sourceCode']>,
    node: Readonly<ExportNode>
): ExportSuggestion[] {
    if (isNamedExportWithDeclaration(node)) {
        return [ {
            messageId: 'removeExportKeyword',
            fix(fixer) {
                return removeExportKeywords(sourceCode, fixer, node);
            }
        } ];
    }

    if (isNamedDefaultExportDeclaration(node)) {
        return [ {
            messageId: 'removeExportKeyword',
            fix(fixer) {
                return removeExportKeywords(sourceCode, fixer, node);
            }
        } ];
    }

    if (isLocalNamedExportList(node) && sourceCode.getCommentsInside(asRuleNode(node)).length === 0) {
        return [ {
            messageId: 'removeExportStatement',
            fix(fixer) {
                return fixer.removeRange(expectNodeRange(node));
            }
        } ];
    }

    return [];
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
        const exportNodes: ExportNode[] = [];
        let hasTestCase = false;

        return createMochaVisitors(context, {
            'Program:exit'() {
                if (!hasTestCase || exportNodes.length === 0) {
                    return;
                }

                for (const node of exportNodes) {
                    const suggestions = createExportSuggestions(context.sourceCode, node);

                    context.report(
                        suggestions.length === 0
                            ? {
                                node,
                                messageId: 'unexpectedExport'
                            }
                            : {
                                node,
                                messageId: 'unexpectedExport',
                                suggest: suggestions
                            }
                    );
                }
            },

            anyTestEntity() {
                if (!hasTestCase) {
                    hasTestCase = true;
                }
            },

            ExportNamedDeclaration(node) {
                exportNodes.push(node);
            },

            ExportDefaultDeclaration(node) {
                exportNodes.push(node);
            },

            ExportAllDeclaration(node) {
                exportNodes.push(node);
            }
        });
    }
};
