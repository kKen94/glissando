import { describe, expect, expectTypeOf, it } from 'vitest';

import { DEFAULT_LANGUAGE, LANGUAGES, LANGUAGE_NAMES, isLanguage } from '@constants';
import type { Language } from '@models';

describe('Given the interface languages', () => {
  it('Then LANGUAGES has every language of the model once, so the picker and the translation spec miss none', () => {
    expectTypeOf<(typeof LANGUAGES)[number]>().toEqualTypeOf<Language>();
    expect(new Set(LANGUAGES).size).toBe(LANGUAGES.length);
  });

  it('Then the default language is one of them', () => {
    expect(LANGUAGES).toContain(DEFAULT_LANGUAGE);
  });

  it('Then each one has its own name, written in itself', () => {
    expect(Object.keys(LANGUAGE_NAMES).sort()).toEqual([...LANGUAGES].sort());
  });

  describe('When a value is checked', () => {
    it.each(['it', 'en', 'de', 'es', 'fr'])('Then %s is a language', value => {
      expect(isLanguage(value)).toBe(true);
    });

    it.each(['', 'EN', 'pt', 'en-GB', null, undefined])('Then %s is not', value => {
      expect(isLanguage(value)).toBe(false);
    });
  });
});
