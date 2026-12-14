import { describe, expect, it } from 'vitest';

import { FAMILIARITY_TEXTS, FAMILY_HINT, GENRE_FAMILIES, GENRE_WORDS, LANGUAGES } from '@constants';
import { familiesOfGenre } from '@helpers';

import { TRANSLATIONS } from '../_translations';

describe('Given the words that name each family in the genres of Spotify', () => {
  it('Then every family has words, written the way genres are compared, and each names its family', () => {
    for (const family of GENRE_FAMILIES) {
      const words = GENRE_WORDS[family.id];
      expect(words.length).toBeGreaterThan(0);
      for (const word of words) {
        expect(word).toMatch(/^[a-z0-9&]+(?: [a-z0-9&]+)*$/);
        expect(familiesOfGenre(word)).toContain(family.id);
      }
    }
  });

  it('Then no word is listed twice', () => {
    const words = Object.values(GENRE_WORDS).flat();

    expect(new Set(words).size).toBe(words.length);
  });
});

describe('Given what the page takes from the listening', () => {
  it('Then it picks a few families, each with a real share of it', () => {
    expect(FAMILY_HINT.max).toBeGreaterThanOrEqual(1);
    expect(FAMILY_HINT.max).toBeLessThan(GENRE_FAMILIES.length);
    expect(FAMILY_HINT.minShare).toBeGreaterThan(0);
    expect(FAMILY_HINT.minShare).toBeLessThan(1 / FAMILY_HINT.max);
  });

  it('Then the line under a familiar song is written in every language', () => {
    for (const language of LANGUAGES) {
      for (const key of Object.values(FAMILIARITY_TEXTS)) {
        expect(TRANSLATIONS[language][key], `${key} in ${language}`).toEqual(expect.any(String));
      }
    }
  });
});
