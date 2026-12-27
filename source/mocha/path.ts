import type { DynamicPath } from '../ast/member-expression.ts';
import type { NameDetails } from './name-details.ts';

export function convertNameToPathArray(name: string): readonly string[] {
    return name.split('.');
}

function isPathPrefixOf(fullPath: DynamicPath, pathToMatch: DynamicPath): boolean {
    return pathToMatch.every(function (segment, index) {
        return segment === fullPath[index];
    });
}

export function isSamePath(pathA: DynamicPath, pathB: DynamicPath): boolean {
    return pathA.length === pathB.length && pathA[0] === pathB[0] && isPathPrefixOf(pathA, pathB);
}

export function getUniqueBaseNames(nameDetailsList: readonly NameDetails[]): readonly string[] {
    const baseNames = new Set<string>();
    for (const { path } of nameDetailsList) {
        const [ baseName ] = path;
        if (baseName !== undefined) {
            baseNames.add(baseName);
        }
    }

    return Array.from(baseNames);
}
