import type { FromSchema } from 'json-schema-to-ts';

export const allowMochaCallOptionSchema = {
    type: 'object',
    properties: {
        allow: {
            type: 'array',
            items: {
                type: 'string'
            }
        }
    },
    additionalProperties: false
} as const;

type AllowMochaCallOption = FromSchema<typeof allowMochaCallOptionSchema>;
export type ResolvedAllowMochaCallOption = AllowMochaCallOption & { readonly allow: readonly string[]; };

export const defaultAllowMochaCallOption: ResolvedAllowMochaCallOption = { allow: [] };

export function normalizeMochaCallName(value: unknown): string {
    if (typeof value !== 'string') {
        return '';
    }

    return value.endsWith('()') ? value : `${value}()`;
}
