import { describe, expect, it } from 'vitest';

import { keptSongs } from '../../../scripts/atlas/kept';
import { FIRST_PIECE, INDEX, SECOND_PIECE } from '../_atlas-file';

const ANNI = 'kept:mbid-883:glianni';
const ANIME = 'kept:mbid-max:dueanime';
const TEMA = 'kept:mbid-max:tema';
const INNUENDO = 'kept:mbid-queen:innuendo';

describe('Given the atlas the page uses now', () => {
  const kept = keptSongs({ index: INDEX, pieces: [FIRST_PIECE, SECOND_PIECE] });

  it('Then a new build has each of its songs, with the genres of its artist, under an id that stays', () => {
    const unheard = { listens: 0, listeners: 0, famous: false };
    const pop = { ...unheard, families: ['pop'], styles: ['italoDisco'] };

    expect(kept.candidates).toEqual([
      { mbid: ANNI, ...pop, italian: true },
      { mbid: ANIME, ...pop, italian: true },
      { mbid: TEMA, ...pop, italian: false },
      { mbid: INNUENDO, ...unheard, families: ['rock'], styles: [], italian: false },
    ]);
  });

  it('Then each has its details: its own credit, no year when it is unknown, and no code when it has none', () => {
    expect(kept.metadata[ANNI]).toEqual({
      mbid: ANNI,
      title: 'Gli anni',
      artist: '883',
      artistMbid: 'mbid-883',
      area: '',
      year: 1995,
      lengthMs: null,
      isrcs: ['ITB009500001'],
    });
    expect(kept.metadata[ANIME]).toMatchObject({ artist: 'Max Pezzali & Nek', isrcs: [] });
    expect(kept.metadata[TEMA]).toMatchObject({ artist: 'Max Pezzali', year: null });
  });

  it('Then each has its sound and its reading, with no levels for a song nobody read', () => {
    expect(kept.sound[ANNI]).toEqual({
      valence: 0,
      energy: 51 / 63,
      danceability: 1,
      acousticness: 52 / 63,
      instrumentalness: 52 / 63,
      speechiness: 52 / 63,
      mode: 0,
    });
    expect(kept.ratings).toEqual({
      [ANNI]: { v: '1492101430', c: 2, l: 'it' },
      [ANIME]: { v: '0000000000', c: 0, l: 'it' },
      [TEMA]: { v: '', c: 0, l: 'none' },
      [INNUENDO]: { v: '0000003090', c: 1, l: 'en' },
    });
    expect(kept.lyrics).toEqual({
      [ANNI]: 'missing',
      [ANIME]: 'missing',
      [TEMA]: 'instrumental',
      [INNUENDO]: 'missing',
    });
  });

  it('Then its artists have their name and genres, for those a new build does not find', () => {
    expect(kept.artists).toMatchObject({
      'mbid-883': { mbid: 'mbid-883', name: '883', italian: true, families: ['pop'], listens: 0 },
      'mbid-queen': { mbid: 'mbid-queen', name: 'Queen', italian: false, families: ['rock'], listens: 0 },
    });
  });
});
