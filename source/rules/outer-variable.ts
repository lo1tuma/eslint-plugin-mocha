import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, Scope, SourceCode } from 'eslint';
import type { TrackedBinding } from '../tracked-callback-reference-state.ts';

type Identifier = Extract<Rule.Node, { readonly type: 'Identifier'; }>;

function isVisibleIn(scope: Readonly<Scope.Scope> | null, binding: TrackedBinding): boolean {
    return scope !== null && (
        scope.variables.some(function (variable) {
            return variable === binding;
        }) ||
        isVisibleIn(scope.upper, binding)
    );
}

function isRead(variable: Readonly<Scope.Variable>): boolean {
    return variable.references.some(function (reference) {
        return reference.isRead();
    });
}

export function isReadableOuterVariable(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<Identifier>,
    callbackBinding: TrackedBinding
): boolean {
    const variable = findVariable(sourceCode.getScope(node), node.name);
    return variable === null || !isVisibleIn(variable.scope, callbackBinding) && isRead(variable);
}
