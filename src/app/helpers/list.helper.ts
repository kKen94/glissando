/**
 * A list with an item added, or taken away when it is there already.
 *
 * @param list The list.
 * @param item The item.
 * @returns A new list.
 */
export const toggled = <T>(list: readonly T[], item: T): T[] =>
  list.includes(item) ? list.filter(other => other !== item) : [...list, item];

/**
 * Whether a value read from outside is a list. Unlike `Array.isArray`, it keeps the type of the items when the value
 * was typed as a list already.
 *
 * @param value Any value.
 * @returns Whether it is an array.
 */
export const isList = (value: unknown): value is readonly unknown[] => Array.isArray(value);
