import { findVariable } from '@eslint-community/eslint-utils';
import type { Rule, SourceCode } from 'eslint';
import { isRecord } from '../record.ts';
import { isCallExpression, isIdentifier, isMemberExpression } from './node-types.ts';
import { asRuleNode } from './rule-node.ts';
import type { TraversableNode } from './visit-child-nodes.ts';

export const promiseMethodNames: ReadonlySet<string> = new Set([ 'then', 'catch', 'finally' ]);

function isPromiseConstructor(sourceCode: Readonly<SourceCode>, node: Readonly<TraversableNode>): boolean {
    return isIdentifier(node) && node.name === 'Promise' &&
        (findVariable(sourceCode.getScope(asRuleNode(node)), node.name)?.defs.length ?? 0) === 0;
}

function getNamedCallee(node: Readonly<TraversableNode>): Readonly<TraversableNode> | null {
    if (!isCallExpression(node)) {
        return null;
    }
    const { callee } = node;
    return isMemberExpression(callee) && !callee.optional && !callee.computed ? callee : null;
}

function isPromiseFactory(name: string): boolean {
    return name === 'resolve' || name === 'reject';
}

type PromiseMethod = { readonly name: string; readonly object: Readonly<TraversableNode>; };

function readPromiseMethod(member: Readonly<TraversableNode> | null): PromiseMethod | null {
    if (member?.type !== 'MemberExpression' || !isIdentifier(member.property)) {
        return null;
    }
    return { name: member.property.name, object: member.object };
}

export function isKnownPromiseChain(sourceCode: Readonly<SourceCode>, node: Readonly<TraversableNode>): boolean {
    if (node.type === 'NewExpression') {
        return isPromiseConstructor(sourceCode, node.callee);
    }

    const method = readPromiseMethod(getNamedCallee(node));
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

function readAwaitedTypeAsPromised(
    typeChecker: Readonly<Record<string, unknown>>
): TypeCheckerLike['getPromisedTypeOfPromise'] | undefined {
    const { getAwaitedType } = typeChecker;

    if (typeof getAwaitedType !== 'function') {
        return undefined;
    }

    // The native TypeScript backends have no `getPromisedTypeOfPromise`. `getAwaitedType` returns the type itself for
    // anything that is not promise-like, so a different answer means the type was unwrapped as a promise.
    return function getPromisedType(type: unknown): unknown {
        const awaitedType: unknown = getAwaitedType.call(typeChecker, type);

        return awaitedType === type ? undefined : awaitedType;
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
