import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, Scope, SourceCode } from 'eslint';
import { mapWithArgs } from '../list.ts';
import {
    type DynamicPath,
    getIdentifierName,
    isConstantPath
} from './member-expression.ts';
import {
    expectVariableDeclaration,
    type IdentifierPattern,
    isAssignmentProperty,
    isIdentifierPattern,
    isObjectPattern,
    isVariableDeclarator,
    type ObjectPattern,
    type VariableDeclarator
} from './node-types.ts';
import { findParentNodeAndPathForIdentifier, type ResolvedReference } from './resolved-reference.ts';
import { asRuleNode } from './rule-node.ts';

function isAliasConstAssignment(node: Rule.Node): node is VariableDeclarator {
    return isVariableDeclarator(node) && expectVariableDeclaration(node.parent).kind === 'const';
}

type IdentifierWithPath = { readonly identifier: IdentifierPattern; readonly path: DynamicPath; };

function extractIdentifiersFromObjectPattern(
    node: Readonly<ObjectPattern>,
    currentPath: DynamicPath
): readonly IdentifierWithPath[] {
    return node.properties.flatMap(function (property): readonly IdentifierWithPath[] {
        if (!isAssignmentProperty(property)) {
            return [];
        }
        if (property.value.type === 'Identifier') {
            return [ { identifier: property.value, path: [ ...currentPath, getIdentifierName(property.key) ] } ];
        }
        if (property.value.type === 'ObjectPattern') {
            return extractIdentifiersFromObjectPattern(property.value, [
                ...currentPath,
                getIdentifierName(property.key)
            ]);
        }

        return [];
    });
}

function getDeclaredIdentifiers(node: Readonly<VariableDeclarator>): readonly IdentifierWithPath[] {
    if (isIdentifierPattern(node.id)) {
        return [ { identifier: node.id, path: [] } ];
    }

    if (isObjectPattern(node.id)) {
        return extractIdentifiersFromObjectPattern(node.id, []);
    }

    return [];
}

function extendPath(
    parentReference: Readonly<ResolvedReference>,
    originalPath: DynamicPath,
    identifierPath: DynamicPath
): DynamicPath {
    const extendedPath = [ ...parentReference.resolvedPath, ...originalPath, ...identifierPath.slice(1) ];
    const [ callAlias ] = identifierPath;

    if (identifierPath.length === 1 && String(callAlias).endsWith('()')) {
        const lastIndex = extendedPath.length - 1;
        const lastElement = extendedPath[lastIndex];

        if (typeof lastElement === 'string') {
            extendedPath[lastIndex] = `${lastElement}()`;
        }
    }
    return extendedPath;
}

function aliasReferenceToResolvedReference(
    reference: Readonly<Scope.Reference>,
    sourceCode: Readonly<SourceCode>,
    parentReference: Readonly<ResolvedReference>,
    originalPath: DynamicPath
): Readonly<ResolvedReference> {
    const { node, path } = findParentNodeAndPathForIdentifier(sourceCode, asRuleNode(reference.identifier));
    return { node, path, resolvedPath: extendPath(parentReference, originalPath, path) };
}

function isNonInitReference(reference: Readonly<Scope.Reference>): boolean {
    return reference.init !== true;
}

function getNonInitAliasReferences(
    variable: Readonly<Scope.Variable>
): readonly Scope.Reference[] {
    return variable.references.filter(isNonInitReference);
}

function resolveReferencesForBinding(
    sourceCode: Readonly<SourceCode>,
    parent: Readonly<ResolvedReference>,
    binding: Readonly<IdentifierWithPath>
): readonly ResolvedReference[] {
    const { identifier, path } = binding;
    const variable = findVariable(sourceCode.getScope(parent.node), identifier.name);
    if (variable === null) {
        return [];
    }

    return mapWithArgs(
        getNonInitAliasReferences(variable),
        aliasReferenceToResolvedReference,
        sourceCode,
        parent,
        path
    );
}

export function resolveAliasedReferences(
    sourceCode: Readonly<SourceCode>,
    originalResolvedReferences: readonly ResolvedReference[]
): readonly ResolvedReference[] {
    const references: ResolvedReference[] = [];

    function collect(reference: Readonly<ResolvedReference>): void {
        if (isConstantPath(reference.resolvedPath)) {
            references.push(reference);
        }

        if (isAliasConstAssignment(reference.node)) {
            for (const binding of getDeclaredIdentifiers(reference.node)) {
                resolveReferencesForBinding(sourceCode, reference, binding).forEach(collect);
            }
        }
    }

    originalResolvedReferences.forEach(collect);
    return references;
}
