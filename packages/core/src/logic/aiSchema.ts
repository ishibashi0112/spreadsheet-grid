// 追加(2.6.0 / カスタムした表も AI が扱えるように): AI に書かせる値の形(スキーマ)の読み方です(React 非依存)。
//   - JSON Schema のオブジェクトか、Standard JSON Schema(~standard.jsonSchema)に対応した部品を受け取ります。
//     検査の部品には依存しません(利用側が Zod などを渡したときだけ、その部品の validate を使う)。
//   - JSON Schema のときの検査は主な項目だけ(型・候補・範囲・長さ・必須・配列・anyOf)。知らない書き方は通します
//     (受け取った側の parse / run が最後に決める)。
import type { GridAiSchema } from '../model/gridTypes.core';

type JsonSchema = Record<string, unknown>;
type StandardResult = {
  value?: unknown;
  issues?: readonly { message: string; path?: readonly unknown[] | undefined }[] | undefined;
};
type StandardLike = {
  jsonSchema?: { input: (options: { target: string }) => JsonSchema } | undefined;
  validate?: ((value: unknown) => StandardResult | Promise<StandardResult>) | undefined;
};

export type SchemaReadResult = { value: unknown } | { error: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const standardOf = (schema: GridAiSchema): StandardLike | null =>
  '~standard' in schema ? (schema['~standard'] as StandardLike) : null;

// 追加(2.7.1 / 2.7 の総点検 R3-05): スキーマの中の参照($ref)を、参照先の中身に置き換えます。道具の形の途中に置くと
//   「#/$defs/…」の指す先(根元)が変わり、定義が不正になっていたためです。自分を参照する形は開ききれないので、2 度目は
//   何でもよい形({})にします(受け取った側の検査・parse / run が決める)。
const inlineRefs = (root: JsonSchema): JsonSchema => {
  const resolve = (ref: string): unknown =>
    ref === '#'
      ? root
      : ref
          .slice(2)
          .split('/')
          .map((part) => decodeURIComponent(part).replace(/~1/gu, '/').replace(/~0/gu, '~'))
          .reduce<unknown>((node, part) => (isRecord(node) || Array.isArray(node) ? (node as JsonSchema)[part] : undefined), root);
  const walk = (node: unknown, opened: readonly string[], isMap: boolean): unknown => {
    if (Array.isArray(node)) {
      return node.map((item) => walk(item, opened, false));
    }
    if (!isRecord(node)) {
      return node;
    }
    const { $ref: ref, ...rest } = node;
    if (!isMap && typeof ref === 'string' && ref.startsWith('#')) {
      const target = opened.includes(ref) ? {} : resolve(ref);
      return {
        ...(isRecord(target) ? (walk(target, [...opened, ref], false) as JsonSchema) : {}),
        ...(walk(rest, opened, false) as JsonSchema),
      };
    }
    return Object.fromEntries(
      Object.entries(node).flatMap(([key, value]) =>
        !isMap && (key === '$defs' || key === 'definitions')
          ? []
          : !isMap && (key === 'enum' || key === 'const' || key === 'default' || key === 'examples')
            ? [[key, value]]
            : [[key, walk(value, opened, !isMap && key === 'properties')]],
      ),
    );
  };
  return walk(root, [], false) as JsonSchema;
};

/** AI に渡す JSON Schema にします。JSON Schema を出せない部品なら投げます(書いた人に開発の時点で分かるように)。 */
export const toJsonSchema = (schema: GridAiSchema): JsonSchema => {
  const standard = standardOf(schema);
  if (standard && !standard.jsonSchema) {
    throw new Error(
      'SpreadsheetGrid: this schema library does not support Standard JSON Schema (~standard.jsonSchema). Pass a JSON Schema object instead.',
    );
  }
  // $schema(版の印)は道具の形の途中に置けないので外します(z.toJSONSchema の結果をそのまま渡したときも)。
  const json = { ...(standard?.jsonSchema ? standard.jsonSchema.input({ target: 'draft-2020-12' }) : (schema as JsonSchema)) };
  delete json.$schema;
  return inlineRefs(json);
};

const typeOf = (value: unknown): string => {
  if (value === null) {
    return 'null';
  }
  if (Array.isArray(value)) {
    return 'array';
  }
  return Number.isInteger(value) ? 'integer' : typeof value;
};

// 候補の値が同じか(オブジェクトの候補は中身で)。
const isSameJson = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

// 数・文字の長さ・配列の個数の範囲。
const checkRange = (actual: number, min: unknown, max: unknown, path: string, unit: string): string | null => {
  if (typeof min === 'number' && actual < min) {
    return `${path} must be ${min} or more${unit}`;
  }
  return typeof max === 'number' && actual > max ? `${path} must be ${max} or less${unit}` : null;
};

const checkShape = (schema: unknown, value: unknown, path: string): string | null => {
  if (!isRecord(schema)) {
    return null;
  }
  const choices = schema.anyOf ?? schema.oneOf;
  if (Array.isArray(choices) && choices.length > 0) {
    const problems = choices.map((choice) => checkShape(choice, value, path));
    if (!problems.includes(null)) {
      return problems[0] ?? null;
    }
  }
  const actual = typeOf(value);
  if (schema.type !== undefined) {
    const types: unknown[] = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.includes(actual) && !(actual === 'integer' && types.includes('number'))) {
      return `${path} must be ${types.join(' or ')}, not ${actual}`;
    }
  }
  if (Array.isArray(schema.enum) && !schema.enum.some((item) => isSameJson(item, value))) {
    return `${path} must be one of ${JSON.stringify(schema.enum)}`;
  }
  if (schema.const !== undefined && !isSameJson(schema.const, value)) {
    return `${path} must be ${JSON.stringify(schema.const)}`;
  }
  if (typeof value === 'number') {
    return checkRange(value, schema.minimum, schema.maximum, path, '');
  }
  if (typeof value === 'string') {
    return checkRange(value.length, schema.minLength, schema.maxLength, path, ' characters');
  }
  if (Array.isArray(value)) {
    for (const [index, item] of value.entries()) {
      const problem = checkShape(schema.items, item, `${path}[${index}]`);
      if (problem !== null) {
        return problem;
      }
    }
    return checkRange(value.length, schema.minItems, schema.maxItems, path, ' items');
  }
  return isRecord(value) ? checkObject(schema, value, path) : null;
};

const checkObject = (schema: JsonSchema, value: Record<string, unknown>, path: string): string | null => {
  const properties = isRecord(schema.properties) ? schema.properties : {};
  for (const key of Array.isArray(schema.required) ? schema.required : []) {
    if (!Object.hasOwn(value, String(key))) {
      return `${path}.${key} is missing`;
    }
  }
  for (const [key, item] of Object.entries(value)) {
    if (!Object.hasOwn(properties, key)) {
      if (schema.additionalProperties === false) {
        return `${path}.${key} is not a known field`;
      }
      continue;
    }
    const problem = checkShape(properties[key], item, `${path}.${key}`);
    if (problem !== null) {
      return problem;
    }
  }
  return null;
};

const toReadResult = (result: StandardResult, path: string): SchemaReadResult =>
  result.issues
    ? {
        error: result.issues
          .map((issue) => {
            const at = (issue.path ?? []).map((item) => (isRecord(item) && 'key' in item ? item.key : item)).join('.');
            return `${path}${at === '' ? '' : `.${at}`}: ${issue.message}`;
          })
          .join('; '),
      }
    : { value: result.value };

/**
 * AI の書いた値を形で確かめます。部品の validate が Promise を返すときだけ Promise になります
 * (GridAskBar の答えの読み取りは同期なので、呼ぶ側で分けられるように)。
 */
export const readWithSchema = (
  schema: GridAiSchema,
  value: unknown,
  path: string,
): SchemaReadResult | Promise<SchemaReadResult> => {
  const standard = standardOf(schema);
  if (standard?.validate) {
    const result = standard.validate(value);
    return result instanceof Promise ? result.then((resolved) => toReadResult(resolved, path)) : toReadResult(result, path);
  }
  const problem = checkShape(toJsonSchema(schema), value, path);
  return problem === null ? { value } : { error: problem };
};