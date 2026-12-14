/**
 * A list with an item added, or taken away when it is there already.
 *
 * @param list The list.
 * @param item The item.
 * @returns A new list.
 */
export const toggled = <T>(list: readonly T[], item: T): T[] =>
  list.includes(item) ? list.filter(other => other !== item) : [...list, item];
