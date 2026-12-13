import type { AST, Rule, Scope, SourceCode } from 'eslint';
import type * as ESTree from 'estree';
import { createMochaVisitors } from '../ast/mocha-visitors.ts';
import { expectNodeLocation, expectNodeRange } from '../ast/node-location.ts';
import { getParentNode } from '../ast/node-types.ts';
import { asRuleNode } from '../ast/rule-node.ts';
import { getRuleOption, type InferSchemaOption } from '../rule-options.ts';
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

type InterfaceName = (typeof interfaces)[number];
type Option = InferSchemaOption<typeof optionSchema>;
type ResolvedOption = Option & { readonly interface: InterfaceName; };
type ImportSpecifierNode = Readonly<ESTree.ImportSpecifier>;
type ImportDeclarationNode = Readonly<ESTree.ImportDeclaration>;
type ImportDeclarationSpecifier = Readonly<ImportDeclarationNode['specifiers'][number]>;
type MochaImportBinding = {
    readonly importDeclaration: Readonly<ImportDeclarationNode>;
    readonly specifier: Readonly<ImportSpecifierNode>;
};
type ImmutableImportDefinition<T> = { readonly [Key in keyof T]: T[Key]; };
type MochaImportDefinition = ImmutableImportDefinition<
    Extract<Scope.Definition, { readonly type: 'ImportBinding'; }> & {
        readonly node: ESTree.ImportSpecifier;
        readonly parent: ESTree.ImportDeclaration;
    }
>;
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

function getFirstChildScope(scope: Readonly<Scope.Scope> | null | undefined): Scope.Scope | undefined {
    return scope?.childScopes[0];
}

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

function getMochaModuleScope(sourceCode: Readonly<SourceCode>): Readonly<Scope.Scope> | null {
    const { globalScope } = sourceCode.scopeManager;
    const maybeModuleScope = getFirstChildScope(globalScope);

    return maybeModuleScope?.type === 'module' ? maybeModuleScope : null;
}

function isMochaImportDefinition(
    importDef: Readonly<Scope.Definition> | undefined
): importDef is Readonly<MochaImportDefinition> {
    return importDef?.type === 'ImportBinding' &&
        importDef.parent.source.value === 'mocha' &&
        importDef.node.type === 'ImportSpecifier';
}

function getMochaImportBinding(variable: Readonly<Scope.Variable>): Readonly<MochaImportBinding> | null {
    const importDef = variable.defs[0];

    if (!isMochaImportDefinition(importDef)) {
        return null;
    }

    return {
        importDeclaration: importDef.parent,
        specifier: importDef.node
    };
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

function isFixableImportSpecifier(specifier: Readonly<ImportSpecifierNode>): boolean {
    return isCanonicalNamedImportSpecifier(specifier) && isInterfaceMethodImport(specifier);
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

function removeImportSpecifiers(
    fixer: Rule.RuleFixer,
    sourceCode: Readonly<SourceCode>,
    declaration: Readonly<ImportDeclarationNode>,
    removed: ReadonlySet<ImportSpecifierNode>
): Rule.Fix | Rule.Fix[] | null {
    if (sourceCode.getCommentsInside(asRuleNode(declaration)).length > 0) {
        return null;
    }

    const retained = declaration.specifiers.filter(function (specifier) {
        return !isImportSpecifier(specifier) || !removed.has(specifier);
    });
    if (retained.length === 0) {
        if (
            sourceCode.getCommentsAfter(asRuleNode(declaration)).some(function (comment) {
                return comment.loc?.start.line === declaration.loc?.end.line;
            })
        ) {
            return null;
        }
        return removeFullImportDeclaration(fixer, sourceCode, declaration);
    }

    const edits: Rule.Fix[] = [];
    let pending: ImportSpecifierNode[] = [];
    let previous: Readonly<ImportDeclarationSpecifier> | undefined;
    for (const specifier of declaration.specifiers) {
        if (isImportSpecifier(specifier) && removed.has(specifier)) {
            pending.push(specifier);
            continue;
        }

        const first = pending[0];
        if (first !== undefined) {
            edits.push(fixer.removeRange([ expectNodeRange(first)[0], expectNodeRange(specifier)[0] ]));
            pending = [];
        }
        previous = specifier;
    }

    const last = pending.at(-1);
    if (previous !== undefined && last !== undefined) {
        edits.push(fixer.removeRange([ expectNodeRange(previous)[1], expectNodeRange(last)[1] ]));
    }
    return edits;
}

function createUnexpectedImportDescriptor(
    binding: Readonly<MochaImportBinding>,
    configuredMochaInterface: InterfaceName
): UnexpectedImportDescriptor {
    const { specifier } = binding;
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

function isValueImport(binding: Readonly<MochaImportBinding>): boolean {
    const { importDeclaration, specifier } = binding;
    return Reflect.get(importDeclaration, 'importKind') !== 'type' &&
        Reflect.get(specifier, 'importKind') !== 'type';
}

function canRemoveBinding(
    binding: MochaImportBinding,
    variable: Readonly<Scope.Variable>,
    interfaceName: InterfaceName
): boolean {
    const { importDeclaration, specifier } = binding;
    return hasGlobalInterface(specifier, interfaceName) && isFixableImportSpecifier(specifier) &&
        importDeclaration.specifiers.every(isImportSpecifier) &&
        isValueImport(binding) && variable.references.every(usesImportAsValue);
}

function reportUnexpectedImportBindingsInModule(
    context: Readonly<Rule.RuleContext>,
    configuredMochaInterface: InterfaceName,
    ruleInterface: InterfaceName
): void {
    const moduleScope = getMochaModuleScope(context.sourceCode);
    const reports: MochaImportBinding[] = [];
    const removable = new Map<Readonly<ImportDeclarationNode>, Set<ImportSpecifierNode>>();
    for (const variable of moduleScope?.variables ?? []) {
        const binding = getMochaImportBinding(variable);
        if (binding === null || variable.references.length === 0 || !isInterfaceMethodImport(binding.specifier)) {
            continue;
        }
        reports.push(binding);
        if (
            configuredMochaInterface === ruleInterface && canRemoveBinding(binding, variable, configuredMochaInterface)
        ) {
            const specifiers = removable.get(binding.importDeclaration) ?? new Set();
            specifiers.add(binding.specifier);
            removable.set(binding.importDeclaration, specifiers);
        }
    }

    const attached = new Set<Readonly<ImportDeclarationNode>>();
    for (const binding of reports) {
        const descriptor = createUnexpectedImportDescriptor(binding, configuredMochaInterface);
        const { importDeclaration, specifier } = binding;
        const specifiers = removable.get(importDeclaration);
        if (specifiers?.has(specifier) && !attached.has(importDeclaration)) {
            attached.add(importDeclaration);
            context.report({
                ...descriptor,
                fix(fixer) {
                    return removeImportSpecifiers(fixer, context.sourceCode, importDeclaration, specifiers);
                }
            });
        } else {
            context.report(descriptor);
        }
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
    create(context) {
        const { interface: interfaceToUse } = getRuleOption<ResolvedOption>(context);
        const configuredMochaInterface = getInterface(context.settings);

        return {
            Program() {
                if (configuredMochaInterface === 'require') {
                    return;
                }

                reportUnexpectedImportBindingsInModule(context, configuredMochaInterface, interfaceToUse);
            },
            ...createMochaVisitors(context, {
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
            }, {
                includeAllInterfaces: true
            })
        };
    }
};
