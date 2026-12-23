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
    return isPathPrefixOf(pathA, pathB) && pathA.length === pathB.length;
}

export function getUniqueBaseNames(nameDetailsList: readonly NameDetails[]): readonly string[] {
    const baseNames = nameDetailsList.flatMap(function (nameDetails) {
        return nameDetails.path.slice(0, 1);
    });

    return Array.from(new Set(baseNames));
}
