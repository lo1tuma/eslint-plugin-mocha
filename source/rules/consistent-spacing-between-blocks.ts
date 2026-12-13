import type { AST, Rule } from 'eslint';
import type { Except } from 'type-fest';
import { createMochaVisitors, type VisitorContext } from '../ast/mocha-visitors.ts';
import { expectNodeLocation, expectNodeRange } from '../ast/node-location.ts';
import { type BlockStatement, isBlockStatement, type Program } from '../ast/node-types.ts';
import { getLastOrThrow } from '../list.ts';
import { getTopLevelMochaExpression, isDirectStatementInScope } from './direct-mocha-statement.ts';

const minimumAmountOfLinesBetweenNeeded = 2;

function containsNode(
    nodeA: Readonly<Except<Rule.Node, 'parent'>>,
    nodeB: Readonly<Except<Rule.Node, 'parent'>>
): boolean {
    const rangeA = expectNodeRange(nodeA);
    const rangeB = expectNodeRange(nodeB);

    return rangeB[1] <= rangeA[1] && rangeB[0] >= rangeA[0];
}

function isFirstStatementInScope(scopeNode: Layer['scopeNode'], node: Readonly<Rule.Node>): boolean {
    const [ firstNode ] = scopeNode.body;

    return firstNode === undefined || containsNode(firstNode, node);
}

type Layer = {
    readonly entities: readonly EntityLocation[];
    readonly scopeNode: Readonly<BlockStatement | Program>;
};

type EntityLocation = {
    readonly reportNode: VisitorContext['node'];
    readonly statementNode: Rule.Node;
    readonly beforeToken: Readonly<AST.Token> | null;
};

type SpacingBoundary = {
    readonly previousEnd: number;
    readonly gap: number;
    readonly ending: string;
};

function findSpacingGap(
    sourceCode: Readonly<Rule.RuleContext['sourceCode']>,
    statement: Rule.Node,
    precedingLine: number,
    initialEnd: number
): Except<SpacingBoundary, 'ending'> {
    let nextLine = expectNodeLocation(statement).start.line;
    for (const comment of sourceCode.getCommentsBefore(statement).toReversed()) {
        const { start, end } = expectNodeLocation(comment);
        if (start.line === precedingLine || nextLine - end.line > 1) {
            return { previousEnd: expectNodeRange(comment)[1], gap: nextLine - end.line };
        }
        nextLine = start.line;
    }

    return { previousEnd: initialEnd, gap: nextLine - precedingLine };
}

function getSpacingBoundary(
    sourceCode: Readonly<Rule.RuleContext['sourceCode']>,
    entity: Readonly<EntityLocation>
): SpacingBoundary | null {
    const { beforeToken, statementNode } = entity;
    if (beforeToken === null) {
        return null;
    }

    const gap = findSpacingGap(sourceCode, statementNode, beforeToken.loc.end.line, beforeToken.range[1]);
    const between = sourceCode.text.slice(gap.previousEnd, expectNodeRange(statementNode)[0]);
    const ending = /\r\n|\n|\r/u.exec(between)?.[0] ?? /\r\n|\n|\r/u.exec(sourceCode.text)?.[0] ?? '\n';
    return { ...gap, ending };
}

export const consistentSpacingBetweenBlocksRule: Readonly<Rule.RuleModule> = {
    meta: {
        type: 'suggestion',
        docs: {
            description: 'Require consistent spacing between blocks',
            recommended: false,
            url: 'https://github.com/lo1tuma/eslint-plugin-mocha/blob/main/documentation/rules/' +
                'consistent-spacing-between-blocks.md'
        },
        fixable: 'whitespace',
        schema: [],
        messages: {
            expectedLineBreak: 'Expected line break before this statement.'
        },
        languages: [ 'js/js' ]
    },

    create(context) {
        const layers: Layer[] = [];
        const { sourceCode } = context;

        function addEntityToCurrentLayer(visitorContext: Readonly<VisitorContext>): void {
            const currentLayer = getLastOrThrow(layers);
            if (isDirectStatementInScope(currentLayer.scopeNode, visitorContext.node)) {
                const statementNode = getTopLevelMochaExpression(visitorContext.node);
                layers[layers.length - 1] = {
                    ...currentLayer,
                    entities: [
                        ...currentLayer.entities,
                        {
                            reportNode: visitorContext.node,
                            statementNode,
                            beforeToken: sourceCode.getTokenBefore(statementNode, { includeComments: false })
                        }
                    ]
                };
            }
        }

        function checkCurrentLayer(): void {
            const currentLayer = getLastOrThrow(layers);

            for (const entity of currentLayer.entities) {
                const boundary = getSpacingBoundary(sourceCode, entity);
                if (
                    boundary !== null && boundary.gap < minimumAmountOfLinesBetweenNeeded &&
                    !isFirstStatementInScope(currentLayer.scopeNode, entity.statementNode)
                ) {
                    context.report({
                        node: entity.reportNode,
                        messageId: 'expectedLineBreak',
                        fix(fixer) {
                            return fixer.insertTextAfterRange(
                                [ boundary.previousEnd, boundary.previousEnd ],
                                boundary.ending.repeat(minimumAmountOfLinesBetweenNeeded - boundary.gap)
                            );
                        }
                    });
                }
            }
        }

        return createMochaVisitors(context, {
            suite(visitorContext) {
                addEntityToCurrentLayer(visitorContext);
            },

            suiteCallback(visitorContext) {
                const { node } = visitorContext;
                if (isBlockStatement(node.body)) {
                    layers.push({ entities: [], scopeNode: node.body });
                }
            },

            'suiteCallback:exit'(visitorContext) {
                if (isBlockStatement(visitorContext.node.body)) {
                    checkCurrentLayer();
                    layers.pop();
                }
            },

            Program(node) {
                layers.push({ entities: [], scopeNode: node });
            },

            'Program:exit'() {
                checkCurrentLayer();
            },

            testCase(visitorContext) {
                addEntityToCurrentLayer(visitorContext);
            },

            hook(visitorContext) {
                addEntityToCurrentLayer(visitorContext);
            }
        });
    }
};
