import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The texts of one language, read from the translation files the page loads.
 *
 * @param language The language code, such as `it`.
 * @returns The texts by key.
 */
export const textsOf = (language: string): Readonly<Record<string, string>> =>
  JSON.parse(readFileSync(join(import.meta.dirname, '..', 'public', 'i18n', `${language}.json`), 'utf8')) as Record<
    string,
    string
  >;
