import { describe, expect, it } from 'vitest';

import { DECADES, LYRICS, isDecade, isFamilyId, isLyrics, isStyleOf } from '@constants';

describe('Given the tastes a person can prefer', () => {
  it('Then a stored decade or language is recognized, and anything else is not', () => {
    expect(DECADES.every(decade => isDecade(decade.id))).toBe(true);
    expect(isDecade(1950)).toBe(false);
    expect(isDecade('1960')).toBe(false);
    expect(LYRICS.every(language => isLyrics(language.id))).toBe(true);
    expect(isLyrics('pt')).toBe(false);
  });

  it('Then a family and its genres are recognized, and a genre of another family is not', () => {
    expect(isFamilyId('rock')).toBe(true);
    expect(isFamilyId('polka')).toBe(false);
    expect(isFamilyId(3)).toBe(false);
    expect(isStyleOf('rock', 'genres.style.grunge')).toBe(true);
    expect(isStyleOf('jazz', 'genres.style.grunge')).toBe(false);
    expect(isStyleOf('rock', 7)).toBe(false);
  });
});
