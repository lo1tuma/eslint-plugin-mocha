import type { Rule } from 'eslint';
import { isRuleNode } from '../ast/rule-node.ts';
import { isRecord } from '../record.ts';

function readReportNode(descriptor: unknown): unknown {
    return isRecord(descriptor) ? Object.getOwnPropertyDescriptor(descriptor, 'node')?.value : undefined;
}

export function isMochaCallbackReport(
    mochaCallbacks: WeakSet<Rule.Node>,
    descriptor: unknown
): boolean {
    const node = readReportNode(descriptor);

    return isRuleNode(node) && mochaCallbacks.has(node);
}
