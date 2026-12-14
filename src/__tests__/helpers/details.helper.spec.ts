import { describe, expect, it } from 'vitest';

import { DECADES, LYRICS } from '@constants';
import { isDecade, isLyrics } from '@helpers';

describe('Given the tastes a person can prefer', () => {
  it('Then a stored decade or language is recognized, and anything else is not', () => {
    expect(DECADES.every(decade => isDecade(decade.id))).toBe(true);
    expect(isDecade(1950)).toBe(false);
    expect(isDecade('1960')).toBe(false);
    expect(LYRICS.every(language => isLyrics(language.id))).toBe(true);
    expect(isLyrics('pt')).toBe(false);
  });
});
