import type { Texts } from './texts.model';

/**
 * One text of a language.
 *
 * @param texts The texts of the language.
 * @param key The translation key.
 * @returns The text; the build stops when there is none, or a page would go out without it.
 */
export const textOf = (texts: Texts, key: string): string => {
  const text = texts[key];
  if (text === undefined) {
    throw new Error(`No text for ${key}.`);
  }
  return text;
};
