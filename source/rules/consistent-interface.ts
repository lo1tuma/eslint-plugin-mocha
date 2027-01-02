import type { AST, Rule, Scope, SourceCode } from 'eslint';
import type { ImportDeclaration, ImportSpecifier } from 'estree';
import { createMochaVisitorsForAllInterfaces } from '../ast/mocha-visitors.ts';
import { expectNodeLocation, expectNodeRange } from '../ast/node-location.ts';
import { getParentNode } from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import type { InferSchemaOption, RuleContextWithOption } from '../rule-options.d.ts';
import { getLastOrThrow } from '../list.ts';
import { builtinNames } from '../mocha/descriptors.ts';
import { getInterface } from '../settings.ts';

const interfaces = [ 'BDD', 'TDD' ] as const;
const optionSchema = {
    type: 'object',
    properties: {
        interface: {
            type: 'string',
            enum: interfaces
        }
    },
    additionalProperties: false
} as const;

type InterfaceName = typeof interfaces[number];
type Option = InferSchemaOption<typeof optionSchema>;
type ResolvedOption = Option & { readonly interface: InterfaceName; };
type ImportSpecifierNode = Readonly<ImportSpecifier>;
type ImportDeclarationNode = Readonly<ImportDeclaration>;
type ImportDeclarationSpecifier = Readonly<ImportDeclarationNode['specifiers'][number]>;
type ProgramStatement = Readonly<SourceCode['ast']['body'][number]>;
type UnexpectedImportDescriptor = {
    readonly loc: AST.SourceLocation;
    readonly messageId: 'unexpectedInterface';
    readonly data: {
        readonly actualInterface: string;
        readonly expectedInterface: string;
    };
};

const defaultOption: ResolvedOption = { interface: 'BDD' };
const interfaceMethodNames = new Set([
    'describe',
    'context',
    'suite',
    'it',
    'specify',
    'test',
    'before',
    'after',
    'beforeEach',
    'afterEach',
    'suiteSetup',
    'suiteTeardown',
    'setup',
    'teardown'
]);

function reportUnexpectedInterface(
    context: Readonly<Rule.RuleContext>,
    node: Readonly<Rule.Node>,
    actualInterface: string,
    expectedInterface: string
): void {
    context.report({
        node,
        messageId: 'unexpectedInterface',
        data: {
            actualInterface,
            expectedInterface
        }
    });
}

function isMochaImportDeclaration(statement: ProgramStatement): statement is ImportDeclarationNode {
    return statement.type === 'ImportDeclaration' && statement.source.value === 'mocha';
}

function getImportedName(specifier: Readonly<ImportSpecifierNode>): string {
    return specifier.imported.type === 'Identifier'
        ? specifier.imported.name
        : String(specifier.imported.value);
}

function isInterfaceMethodImport(
    specifier: Readonly<ImportSpecifierNode>
): boolean {
    return interfaceMethodNames.has(getImportedName(specifier));
}

function isCanonicalNamedImportSpecifier(specifier: Readonly<ImportSpecifierNode>): boolean {
    return specifier.local.name === getImportedName(specifier);
}

function isImportSpecifier(
    specifier: Readonly<ImportDeclarationSpecifier>
): specifier is Readonly<ImportSpecifierNode> {
    return specifier.type === 'ImportSpecifier';
}

function removeFullImportDeclaration(
    fixer: Rule.RuleFixer,
    sourceCode: Readonly<SourceCode>,
    importDeclaration: Readonly<ImportDeclarationNode>
): Readonly<Rule.Fix | null> {
    const range = expectNodeRange(importDeclaration);
    const trailingSource = sourceCode.text.slice(range[1]);
    const nextTokenOffset = trailingSource.search(/\S/u);
    const nextRangeStart = range[1] + Math.max(nextTokenOffset, 0);

    return fixer.removeRange([ range[0], nextRangeStart ]);
}

function hasTrailingComment(source: Readonly<SourceCode>, declaration: Readonly<ImportDeclarationNode>): boolean {
    const { line } = expectNodeLocation(declaration).end;
    return source.getCommentsAfter(asRuleNode(declaration)).some(function (comment) {
        return expectNodeLocation(comment).start.line === line;
    });
}

type SpecifierRemoval = {
    readonly specifiers: readonly ImportDeclarationSpecifier[];
    readonly removed: ReadonlySet<ImportDeclarationSpecifier>;
};

function getSpecifierRange(specifiers: readonly ImportDeclarationSpecifier[], index: number): AST.Range {
    return expectNodeRange(getLastOrThrow(specifiers.slice(0, index + 1)));
}

function isFollowedByRetainedSpecifier(removal: SpecifierRemoval, index: number): boolean {
    return removal.specifiers.slice(index).some(function (specifier) {
        return !removal.removed.has(specifier);
    });
}

function getRemovalRange(removal: SpecifierRemoval, index: number): AST.Range {
    const [ start, end ] = getSpecifierRange(removal.specifiers, index);
    if (isFollowedByRetainedSpecifier(removal, index)) {
        const [ nextStart ] = getSpecifierRange(removal.specifiers, index + 1);
        return [ start, nextStart ];
    }
    const [ , previousEnd ] = getSpecifierRange(removal.specifiers, index - 1);
    return [ previousEnd, end ];
}

function removeImportSpecifiers(
    fixer: Rule.RuleFixer,
    sourceCode: Readonly<SourceCode>,
    declaration: Readonly<ImportDeclarationNode>,
    removed: ReadonlySet<ImportDeclarationSpecifier>
): Rule.Fix | Rule.Fix[] | null {
    if (sourceCode.getCommentsInside(asRuleNode(declaration)).length > 0) {
        return null;
    }
    if (declaration.specifiers.length === removed.size) {
        return hasTrailingComment(sourceCode, declaration)
            ? null
            : removeFullImportDeclaration(fixer, sourceCode, declaration);
    }

    return declaration.specifiers.flatMap(function (specifier, index) {
        const removal = { specifiers: declaration.specifiers, removed };
        return removed.has(specifier) ? [ fixer.removeRange(getRemovalRange(removal, index)) ] : [];
    });
}

function createUnexpectedImportDescriptor(
    specifier: Readonly<ImportSpecifierNode>,
    configuredMochaInterface: InterfaceName
): UnexpectedImportDescriptor {
    const loc = expectNodeLocation(specifier.local);

    return {
        loc,
        messageId: 'unexpectedInterface',
        data: {
            actualInterface: 'require',
            expectedInterface: `global ${configuredMochaInterface}`
        }
    };
}

function hasGlobalInterface(specifier: Readonly<ImportSpecifierNode>, interfaceName: InterfaceName): boolean {
    return builtinNames.some(function (entry) {
        return entry.interface === interfaceName && entry.path[0] === getImportedName(specifier);
    });
}

function usesImportAsValue(reference: Readonly<Scope.Reference>): boolean {
    const parent = getParentNode(asRuleNode(reference.identifier));
    return Reflect.get(reference, 'isValueReference') !== false &&
        parent.type !== 'ExportSpecifier' && !reference.isWrite();
}

function isValueImport(node: Readonly<ImportDeclarationNode | ImportSpecifierNode>): boolean {
    return Reflect.get(node, 'importKind') !== 'type';
}

function getReferences(
    sourceCode: Readonly<SourceCode>,
    specifier: Readonly<ImportSpecifierNode>
): readonly Scope.Reference[] {
    return sourceCode.getDeclaredVariables(specifier).flatMap(function (variable) {
        return variable.references;
    });
}

function findUsedInterfaceImports(
    sourceCode: Readonly<SourceCode>,
    declaration: Readonly<ImportDeclarationNode>
): readonly ImportSpecifierNode[] {
    return declaration.specifiers.filter(isImportSpecifier).filter(function (specifier) {
        return isInterfaceMethodImport(specifier) && getReferences(sourceCode, specifier).length > 0;
    });
}

function canUseGlobalInstead(
    sourceCode: Readonly<SourceCode>,
    specifier: Readonly<ImportSpecifierNode>,
    interfaceName: InterfaceName
): boolean {
    return hasGlobalInterface(specifier, interfaceName) && isCanonicalNamedImportSpecifier(specifier) &&
        isValueImport(specifier) && getReferences(sourceCode, specifier).every(usesImportAsValue);
}

function canRemoveSpecifiers(declaration: Readonly<ImportDeclarationNode>): boolean {
    return declaration.specifiers.every(isImportSpecifier) && isValueImport(declaration);
}

type InterfaceNames = {
    readonly configured: InterfaceName;
    readonly expected: InterfaceName;
};

function reportImportDeclaration(
    context: Readonly<Rule.RuleContext>,
    declaration: Readonly<ImportDeclarationNode>,
    interfaceNames: InterfaceNames
): void {
    const { sourceCode } = context;
    const { configured, expected } = interfaceNames;
    const unexpectedImports = findUsedInterfaceImports(sourceCode, declaration);
    const removable = new Set(unexpectedImports.filter(function (specifier) {
        return configured === expected && canRemoveSpecifiers(declaration) &&
            canUseGlobalInstead(sourceCode, specifier, configured);
    }));
    const [ firstRemovable ] = removable;

    function removeUnexpectedImports(fixer: Rule.RuleFixer): ReturnType<typeof removeImportSpecifiers> {
        return removeImportSpecifiers(fixer, sourceCode, declaration, removable);
    }

    for (const specifier of unexpectedImports) {
        context.report({
            ...createUnexpectedImportDescriptor(specifier, configured),
            fix: specifier === firstRemovable ? removeUnexpectedImports : null
        });
    }
}

export const consistentInterfaceRule: Readonly<Rule.RuleModule> = {
    meta: {
        type: 'problem',
        docs: {
            description: 'Enforces consistent use of mocha interfaces',
            recommended: false,
            url: 'https://github.com/lo1tuma/eslint-plugin-mocha/blob/main/documentation/rules/consistent-interface.md'
        },
        fixable: 'code',
        schema: [ optionSchema ],
        defaultOptions: [ defaultOption ],
        messages: {
            unexpectedInterface: 'Unexpected use of {{actualInterface}} interface instead of {{expectedInterface}}'
        },
        languages: [ 'js/js' ]
    },
    create(context: RuleContextWithOption<ResolvedOption>) {
        const { interface: interfaceToUse } = context.options[0];
        const configuredMochaInterface = getInterface(context.settings);

        return {
            Program() {
                if (configuredMochaInterface === 'require') {
                    return;
                }

                for (const statement of context.sourceCode.ast.body) {
                    if (isMochaImportDeclaration(statement)) {
                        reportImportDeclaration(context, statement, {
                            configured: configuredMochaInterface,
                            expected: interfaceToUse
                        });
                    }
                }
            },
            ...createMochaVisitorsForAllInterfaces(context, {
                anyTestEntity(visitorContext) {
                    if (visitorContext.interface !== interfaceToUse) {
                        reportUnexpectedInterface(
                            context,
                            visitorContext.node,
                            visitorContext.interface,
                            interfaceToUse
                        );
                    }
                }
            })
        };
    }
};
