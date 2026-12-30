import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, SourceCode } from 'eslint';
import { isRecord } from '../record.ts';
import { type Identifier, isCallExpression, isIdentifier, isMemberExpression } from './node-types.ts';
import { asRuleNode } from './rule-node.ts';
import type { TraversableNode } from './visit-child-nodes.ts';

const promiseMethodNames: ReadonlySet<string | undefined> = new Set([ 'then', 'catch', 'finally' ]);
const promiseFactoryNames: ReadonlySet<string> = new Set([
    'all',
    'allSettled',
    'any',
    'race',
    'reject',
    'resolve',
    'try'
]);

function isPromiseConstructor(sourceCode: Readonly<SourceCode>, node: Readonly<TraversableNode>): boolean {
    return isIdentifier(node) && node.name === 'Promise' &&
        (findVariable(sourceCode.getScope(asRuleNode(node)), node.name)?.defs.length ?? 0) === 0;
}

type PromiseMethod = { readonly name: string; readonly object: Readonly<TraversableNode>; };

function readPromiseMethod(node: Readonly<TraversableNode>): PromiseMethod | null {
    if (!isCallExpression(node) || !isMemberExpression(node.callee)) {
        return null;
    }
    const { object, property, computed, optional } = node.callee;
    return computed || optional || !isIdentifier(property) ? null : { name: property.name, object };
}

export function isKnownPromiseChain(sourceCode: Readonly<SourceCode>, node: Readonly<TraversableNode>): boolean {
    if (node.type === 'NewExpression') {
        return isPromiseConstructor(sourceCode, node.callee);
    }

    const method = readPromiseMethod(node);
    if (method === null) {
        return false;
    }
    const { name, object } = method;
    return promiseFactoryNames.has(name) ?
        isPromiseConstructor(sourceCode, object) :
        promiseMethodNames.has(name) && isKnownPromiseChain(sourceCode, object);
}

type NodeOfType<Type extends TraversableNode['type']> = Extract<TraversableNode, { readonly type: Type; }>;

function unwrapChainExpression(node: Readonly<TraversableNode>): Readonly<TraversableNode> {
    return node.type === 'ChainExpression' ? node.expression : node;
}

function getNamedPropertyName(node: Readonly<NodeOfType<'MemberExpression'>>): string | undefined {
    return !node.computed && node.property.type === 'Identifier' ? node.property.name : undefined;
}

function getStaticPropertyName(node: Readonly<TraversableNode>): string | undefined {
    if (node.type !== 'MemberExpression') {
        return undefined;
    }

    if (node.property.type === 'Literal') {
        return String(node.property.value);
    }

    return getNamedPropertyName(node);
}

export function isPromiseMethodCall(node: Readonly<TraversableNode>): boolean {
    const value = unwrapChainExpression(node);
    return value.type === 'CallExpression' &&
        promiseMethodNames.has(getStaticPropertyName(unwrapChainExpression(value.callee)));
}

function findArgumentValues(argument: Readonly<TraversableNode> | null): readonly TraversableNode[] {
    if (argument === null) {
        return [];
    }
    if (argument.type === 'SpreadElement') {
        return findArgumentValues(argument.argument);
    }
    return argument.type === 'ArrayExpression' ? argument.elements.flatMap(findArgumentValues) : [ argument ];
}

function findReceivedValues(node: Readonly<TraversableNode>): readonly TraversableNode[] {
    const value = unwrapChainExpression(node);
    if (value.type === 'MemberExpression') {
        return findReceivedValues(value.object);
    }
    return value.type === 'CallExpression'
        ? [ ...value.arguments.flatMap(findArgumentValues), ...findReceivedValues(value.callee) ]
        : [];
}

function findAssignedValues(
    sourceCode: Readonly<SourceCode>,
    identifier: Readonly<Identifier>
): readonly TraversableNode[] {
    const variable = findVariable(sourceCode.getScope(identifier), identifier.name);
    return (variable?.references ?? []).flatMap(function ({ writeExpr }) {
        return writeExpr ?? [];
    });
}

function findPromiseSources(
    sourceCode: Readonly<SourceCode>,
    node: Readonly<TraversableNode>
): readonly TraversableNode[] {
    return isIdentifier(node) ? findAssignedValues(sourceCode, node) : findReceivedValues(node);
}

function containsPromise(
    sourceCode: Readonly<SourceCode>,
    values: readonly TraversableNode[],
    visitedValues: ReadonlySet<TraversableNode>
): boolean {
    if (values.length === 0) {
        return false;
    }
    const visited = new Set([ ...visitedValues, ...values ]);
    const sources = values.flatMap(function (value) {
        return findPromiseSources(sourceCode, value);
    });
    const hasPromise = values.some(function (value) {
        return isPromiseMethodCall(value) || isKnownPromiseChain(sourceCode, value);
    });
    return hasPromise || containsPromise(
        sourceCode,
        sources.filter(function (source) {
            return !visited.has(source);
        }),
        visited
    );
}

export function carriesPromise(sourceCode: Readonly<SourceCode>, expression: Readonly<TraversableNode>): boolean {
    return containsPromise(sourceCode, [ expression ], new Set());
}

type TypeCheckerLike = {
    readonly getPromisedTypeOfPromise: (type: unknown) => unknown;
};

export type ParserServicesWithTypeInformation = {
    readonly getTypeAtLocation: (node: Readonly<Rule.Node>) => unknown;
    readonly getPromisedTypeOfPromise: TypeCheckerLike['getPromisedTypeOfPromise'];
};

const failedTypeLookup = Symbol('failed type lookup');

function isGetTypeAtLocation(
    value: unknown
): value is ParserServicesWithTypeInformation['getTypeAtLocation'] {
    return typeof value === 'function';
}

function isTypeCheckerFactory(value: unknown): value is () => unknown {
    return typeof value === 'function';
}

function isPromisedTypeReader(value: unknown): value is TypeCheckerLike['getPromisedTypeOfPromise'] {
    return typeof value === 'function';
}

function getParserServicesRecord(sourceCode: Readonly<SourceCode>): Record<string, unknown> | undefined {
    const parserServices: unknown = sourceCode.parserServices;

    return isRecord(parserServices) ? parserServices : undefined;
}

function isAwaitedTypeReader(value: unknown): value is (type: unknown) => unknown {
    return typeof value === 'function';
}

function isArgumentlessMethod(value: unknown): value is () => unknown {
    return typeof value === 'function';
}

function isUnionType(type: unknown): type is Record<string, unknown> {
    return isRecord(type) && isArgumentlessMethod(type.isUnion) && type.isUnion() === true;
}

function readAwaitedTypeAsPromised(
    typeChecker: Readonly<Record<string, unknown>>
): TypeCheckerLike['getPromisedTypeOfPromise'] | undefined {
    const { getAwaitedType } = typeChecker;

    if (!isAwaitedTypeReader(getAwaitedType)) {
        return undefined;
    }
    const awaitedTypeReader: (type: unknown) => unknown = getAwaitedType;

    // The native TypeScript backends have no `getPromisedTypeOfPromise`. `getAwaitedType` returns the type itself for
    // anything that is not promise-like, so a different answer means the type was unwrapped as a promise.
    function readAwaitedType(type: unknown): unknown {
        const awaitedType: unknown = awaitedTypeReader.call(typeChecker, type);

        return awaitedType === type ? undefined : awaitedType;
    }

    function isPromiseLikeMember(member: unknown): boolean {
        return readAwaitedType(member) !== undefined;
    }

    function hasOnlyPromiseLikeMembers(members: unknown): boolean {
        return Array.isArray(members) && members.length > 0 && members.every(isPromiseLikeMember);
    }

    // `getAwaitedType` also unwraps the promise member of a union such as `Promise<void> | undefined`, which may still
    // be a plain value at runtime. Like `getPromisedTypeOfPromise`, a union is promise-like only when every member is.
    return function getPromisedType(type: unknown): unknown {
        if (isUnionType(type) && !hasOnlyPromiseLikeMembers(type.types)) {
            return undefined;
        }

        return readAwaitedType(type);
    };
}

function getTypeChecker(services: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> | undefined {
    const program = isRecord(services.program) ? services.program : undefined;

    if (!isTypeCheckerFactory(program?.getTypeChecker)) {
        return undefined;
    }

    const typeChecker = program.getTypeChecker();

    return isRecord(typeChecker) ? typeChecker : undefined;
}

function getPromisedTypeReader(
    services: Readonly<Record<string, unknown>>
): TypeCheckerLike['getPromisedTypeOfPromise'] | undefined {
    const typeChecker = getTypeChecker(services);

    if (typeChecker === undefined) {
        return undefined;
    }

    const { getPromisedTypeOfPromise } = typeChecker;

    if (getPromisedTypeOfPromise === undefined) {
        return readAwaitedTypeAsPromised(typeChecker);
    }

    return isPromisedTypeReader(getPromisedTypeOfPromise) ? getPromisedTypeOfPromise : undefined;
}

export function getParserServicesWithTypeInformation(
    sourceCode: Readonly<SourceCode>
): Readonly<ParserServicesWithTypeInformation> | undefined {
    const services = getParserServicesRecord(sourceCode);

    if (services === undefined || !isGetTypeAtLocation(services.getTypeAtLocation)) {
        return undefined;
    }

    const promisedTypeReader = getPromisedTypeReader(services);

    if (promisedTypeReader === undefined) {
        return undefined;
    }

    return {
        getTypeAtLocation: services.getTypeAtLocation,
        getPromisedTypeOfPromise: promisedTypeReader
    };
}

function getExpressionType(
    parserServices: Readonly<ParserServicesWithTypeInformation>,
    expression: Readonly<TraversableNode>
): unknown {
    try {
        return parserServices.getTypeAtLocation(asRuleNode(expression));
    } catch {
        return failedTypeLookup;
    }
}

export function hasPromiseLikeType(
    parserServices: Readonly<ParserServicesWithTypeInformation>,
    expression: Readonly<TraversableNode>
): boolean {
    const type = getExpressionType(parserServices, expression);

    return type !== failedTypeLookup && parserServices.getPromisedTypeOfPromise(type) !== undefined;
}
