/**
 * Narrows a value read from storage to an object, before its fields are checked one by one.
 *
 * @param value Any value.
 * @returns Whether it is a plain object.
 */
export const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Narrows a value read from storage to a list of strings.
 *
 * @param value Any value.
 * @returns The strings it holds, or none when it is not a list.
 */
export const stringsOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
