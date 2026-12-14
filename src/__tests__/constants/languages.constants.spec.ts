import { describe, expect, it } from 'vitest';

import { DEFAULT_LANGUAGE, LANGUAGES, LANGUAGE_NAMES, isLanguage } from '@constants';

describe('Given the interface languages', () => {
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
