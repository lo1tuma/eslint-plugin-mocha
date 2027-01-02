import {
    builtinNames,
    type CustomMochaEntityType,
    type MochaInterface,
    type NameDetailsConfig
} from './descriptors.ts';
import { buildAllNameDetailsWithVariants, type NameDetails } from './name-details.ts';
import { convertNameToPathArray } from './path.ts';

export type CustomNameConfig = Pick<NameDetailsConfig, 'interface'> & {
    readonly name: string;
    readonly type: CustomMochaEntityType;
};

function nameConfigToNameDetails(nameConfig: Readonly<CustomNameConfig>): Readonly<NameDetailsConfig> {
    return {
        path: convertNameToPathArray(nameConfig.name),
        interface: nameConfig.interface,
        type: nameConfig.type,
        modifier: null,
        config: null
    };
}

function hasMatchingInterface(
    nameDetails: Readonly<NameDetailsConfig>,
    interfaceToUse: MochaInterface
): boolean {
    return interfaceToUse === 'require' || nameDetails.interface === interfaceToUse;
}

function hasMatchingCustomInterface(
    nameDetails: Readonly<NameDetailsConfig>,
    interfaceToUse: MochaInterface
): boolean {
    return nameDetails.interface === 'require' || hasMatchingInterface(nameDetails, interfaceToUse);
}

function filterByInterface(
    nameDetailsList: readonly NameDetailsConfig[],
    interfaceToUse: MochaInterface
): readonly NameDetailsConfig[] {
    return nameDetailsList.filter(function (nameDetails) {
        return hasMatchingInterface(nameDetails, interfaceToUse);
    });
}

function filterCustomNamesByInterface(
    nameDetailsList: readonly NameDetailsConfig[],
    interfaceToUse: MochaInterface
): readonly NameDetailsConfig[] {
    return nameDetailsList.filter(function (nameDetails) {
        return hasMatchingCustomInterface(nameDetails, interfaceToUse);
    });
}

const allBuiltinNameDetails = buildAllNameDetailsWithVariants(builtinNames);

const builtinNameDetailsByInterface: Readonly<Record<MochaInterface, readonly NameDetails[]>> = {
    BDD: buildAllNameDetailsWithVariants(filterByInterface(builtinNames, 'BDD')),
    TDD: buildAllNameDetailsWithVariants(filterByInterface(builtinNames, 'TDD')),
    require: allBuiltinNameDetails
};

function buildAdditionalNameDetails(additionalNames: readonly CustomNameConfig[]): readonly NameDetails[] {
    const additionalNameDetails = additionalNames.map(nameConfigToNameDetails);

    return buildAllNameDetailsWithVariants(additionalNameDetails);
}

function buildAdditionalNameDetailsForInterface(
    additionalNames: readonly CustomNameConfig[],
    interfaceToUse: MochaInterface
): readonly NameDetails[] {
    const additionalNameDetails = additionalNames.map(nameConfigToNameDetails);

    return buildAllNameDetailsWithVariants(filterCustomNamesByInterface(additionalNameDetails, interfaceToUse));
}

export const getAllCustomNameDetails = buildAdditionalNameDetails;

export const getCustomNameDetailsForInterface = buildAdditionalNameDetailsForInterface;

export function getAllNames(
    additionalNames: readonly CustomNameConfig[],
    interfaceToUse: MochaInterface,
    includeAllInterfaces = false
): readonly NameDetails[] {
    if (includeAllInterfaces) {
        return [ ...allBuiltinNameDetails, ...getAllCustomNameDetails(additionalNames) ];
    }

    return [
        ...builtinNameDetailsByInterface[interfaceToUse],
        ...getCustomNameDetailsForInterface(additionalNames, interfaceToUse)
    ];
}
