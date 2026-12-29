import { basename } from 'node:path';
import { describe, expect, it } from 'vitest';

import { DEFAULT_LANGUAGE, LANGUAGES } from '@constants';

import { readSource, requireFiles, stripComments } from './_helpers';

const translationFiles = requireFiles('public/i18n');
const keysOf = (language: string): Record<string, unknown> =>
  JSON.parse(readSource(`public/i18n/${language}.json`)) as Record<string, unknown>;

/**
 * The keys that are read: `'key' | translate` in the templates of the app, and keys written as strings in TypeScript,
 * by the app or by the script that writes its pages.
 */
const usedKeys = (): Set<string> => {
  const sources = [...requireFiles('src/app'), ...requireFiles('scripts/pages')].filter(
    file => file.endsWith('.html') || file.endsWith('.ts'),
  );
  const known = Object.keys(keysOf(DEFAULT_LANGUAGE));
  const keys = new Set<string>();
  for (const file of sources) {
    const source = file.endsWith('.ts') ? stripComments(readSource(file)) : readSource(file);
    for (const match of source.matchAll(/'([a-z][\w-]*(?:\.[\w-]+)+)'\s*\|\s*translate/g)) {
      keys.add(match[1] ?? '');
    }
    for (const key of known.filter(candidate => source.includes(`'${candidate}'`))) {
      keys.add(key);
    }
  }
  return keys;
};

describe('Given the translation files', () => {
  it('Then there is one file per interface language, and no other', () => {
    expect(translationFiles.map(file => basename(file, '.json')).sort()).toEqual([...LANGUAGES].sort());
  });

  for (const language of LANGUAGES) {
    it(`Then ${language} has its keys in alphabetical order`, () => {
      const keys = Object.keys(keysOf(language)).map(key => key.toLowerCase());

      expect(keys, 'Run npm run format').toEqual([...keys].sort());
    });

    it(`Then ${language} has exactly the keys of ${DEFAULT_LANGUAGE}, each with a text`, () => {
      const reference = Object.keys(keysOf(DEFAULT_LANGUAGE)).sort();
      const texts = keysOf(language);

      expect(Object.keys(texts).sort()).toEqual(reference);
      const empty = Object.entries(texts).filter(([, text]) => typeof text !== 'string' || text.trim() === '');
      expect(
        empty.map(([key]) => key),
        `Write a text for these keys in ${language}.json`,
      ).toEqual([]);
    });
  }

  it('Then every key that is read exists, and every key exists because something reads it', () => {
    const used = [...usedKeys()].sort();
    const defined = Object.keys(keysOf(DEFAULT_LANGUAGE)).sort();

    expect(
      used.filter(key => !defined.includes(key)),
      'Add these keys to every translation file',
    ).toEqual([]);
    expect(
      defined.filter(key => !used.includes(key)),
      'Remove these unused keys from every translation file',
    ).toEqual([]);
  });
});
