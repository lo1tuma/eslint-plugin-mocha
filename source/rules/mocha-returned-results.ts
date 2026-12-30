import type { SourceCode } from 'eslint';
import { isReturnStatement, type ReturnStatement } from '../ast/node-types.ts';
import { expectReturnedExpression } from '../ast/return-statement.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { type TraversableNode, visitWithoutNestedFunctions } from '../ast/visit-child-nodes.ts';
import { isThisSkipCall } from '../mocha/skip-member.ts';
import { isLiteralOrUndefinedReturn } from './mocha-return-rule.ts';

export function findReturnsWithResult(
    sourceCode: Readonly<SourceCode>,
    body: Readonly<TraversableNode>
): readonly ReturnStatement[] {
    const returns: ReturnStatement[] = [];
    visitWithoutNestedFunctions(sourceCode, body, function (node) {
        const statement = asRuleNode(node);
        if (isReturnStatement(statement) && !isLiteralOrUndefinedReturn(statement)) {
            returns.push(statement);
        }
    });
    return returns;
}

export function isReturnOfSkip(node: Readonly<ReturnStatement>): boolean {
    return isThisSkipCall(expectReturnedExpression(node));
}
