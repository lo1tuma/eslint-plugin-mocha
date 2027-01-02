import type { AST, Rule, Scope, SourceCode } from 'eslint';
import type { ImportSpecifier } from 'estree';
import { createMochaVisitorsForAllInterfaces } from '../ast/mocha-visitors.ts';
import { expectNodeLocation } from '../ast/node-location.ts';
import { getParentNode } from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import type { InferSchemaOption, RuleContextWithOption } from '../rule-options.d.ts';
import { builtinNames } from '../mocha/descriptors.ts';
import { getInterface } from '../settings.ts';
import {
    type ImportDeclarationNode,
    type ImportDeclarationSpecifier,
    removeImportSpecifiers
} from './mocha-import-removal.ts';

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
