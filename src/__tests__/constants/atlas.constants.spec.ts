import { describe, expect, it } from 'vitest';

import { ATLAS, DECADES, GENRE_FAMILIES, LYRICS, MOODS, TOP_LEVEL, comparableName, songKey } from '@constants';

describe('Given the atlas of songs', () => {
  it('Then every song has a title, an artist and a level for each face', () => {
    for (const song of ATLAS) {
      expect(song.title, JSON.stringify(song)).not.toBe('');
      expect(song.artist, JSON.stringify(song)).not.toBe('');
      expect(song.moods, song.title).toHaveLength(MOODS.length);
      expect(
        song.moods.every(level => Number.isInteger(level) && level >= 0 && level <= TOP_LEVEL),
        song.title,
      ).toBe(true);
      expect(
        song.moods.some(level => level > 0),
        `${song.title} has no face`,
      ).toBe(true);
    }
  });

  it('Then every song belongs to a known family, and its decade and language are known or missing', () => {
    const families: readonly string[] = GENRE_FAMILIES.map(family => family.id);
    const decades: readonly (number | null)[] = [...DECADES.map(decade => decade.id), null];
    const lyrics: readonly (string | null)[] = [...LYRICS.map(language => language.id), null];
    for (const song of ATLAS) {
      expect(song.families.length, song.title).toBeGreaterThan(0);
      expect(
        song.families.every(family => families.includes(family)),
        song.title,
      ).toBe(true);
      expect(decades, song.title).toContain(song.decade);
      expect(lyrics, song.title).toContain(song.lyrics);
    }
  });

  it('Then every family has songs, and no song is there twice', () => {
    for (const family of GENRE_FAMILIES) {
      expect(
        ATLAS.some(song => song.families.includes(family.id)),
        family.id,
      ).toBe(true);
    }
    expect(new Set(ATLAS.map(songKey)).size).toBe(ATLAS.length);
  });

  it('Then a song without a decade or a language keeps them missing', () => {
    const soWhat = ATLAS.find(song => song.title === 'So What');

    expect(soWhat?.decade).toBeNull();
    expect(soWhat?.lyrics).toBe('none');
    expect(ATLAS.find(song => song.title === 'Now We Are Free')?.lyrics).toBeNull();
  });

  it('Then names compare without accents, case or punctuation', () => {
    expect(comparableName('Sigur Rós')).toBe(comparableName('sigur ros'));
    expect(comparableName("Guns N' Roses")).toBe('gunsnroses');
    expect(songKey({ title: 'Respect', artist: 'Aretha Franklin' })).toBe('Respect — Aretha Franklin');
  });
});
