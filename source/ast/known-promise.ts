import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, SourceCode } from 'eslint';
import { isRecord } from '../record.ts';
import { isCallExpression, isIdentifier, isMemberExpression } from './node-types.ts';
import { asRuleNode } from './rule-node.ts';
import type { TraversableNode } from './visit-child-nodes.ts';

export const promiseMethodNames: ReadonlySet<string | undefined> = new Set([ 'then', 'catch', 'finally' ]);

function isPromiseConstructor(sourceCode: Readonly<SourceCode>, node: Readonly<TraversableNode>): boolean {
    return isIdentifier(node) && node.name === 'Promise' &&
        (findVariable(sourceCode.getScope(asRuleNode(node)), node.name)?.defs.length ?? 0) === 0;
}

function isPromiseFactory(name: string): boolean {
    return name === 'resolve' || name === 'reject';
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
    return isPromiseFactory(name) ?
        isPromiseConstructor(sourceCode, object) :
        promiseMethodNames.has(name) && isKnownPromiseChain(sourceCode, object);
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
