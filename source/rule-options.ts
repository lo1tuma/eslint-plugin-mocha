import type { Rule } from 'eslint';
import type { FromSchema, JSONSchema } from 'json-schema-to-ts';

export type InferSchemaOption<TSchema extends JSONSchema> = FromSchema<TSchema>;

export type RuleContextWithOption<Option> = Readonly<Rule.RuleContext> & {
    readonly options: readonly [option: Option];
};
