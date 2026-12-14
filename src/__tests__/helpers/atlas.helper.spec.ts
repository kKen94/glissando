import { describe, expect, it } from 'vitest';

import { comparableName, songKey, toSong } from '@helpers';

describe('Given a song of the atlas', () => {
  it('Then a row becomes a song, and a family, a decade or a language the page does not know is left out', () => {
    expect(toSong('Hurt|Johnny Cash|3200000000|blues|2000|en')).toEqual({
      title: 'Hurt',
      artist: 'Johnny Cash',
      moods: [3, 2, 0, 0, 0, 0, 0, 0, 0, 0],
      families: ['blues'],
      decade: 2000,
      lyrics: 'en',
    });
    expect(toSong('A Song|An Artist|0000000001|polka,jazz|1830|pt')).toMatchObject({
      families: ['jazz'],
      decade: null,
      lyrics: null,
    });
  });

  it('Then names compare without accents, case or punctuation', () => {
    expect(comparableName('Sigur Rós')).toBe(comparableName('sigur ros'));
    expect(comparableName("Guns N' Roses")).toBe('gunsnroses');
    expect(songKey({ title: 'Respect', artist: 'Aretha Franklin' })).toBe('Respect — Aretha Franklin');
  });
});
