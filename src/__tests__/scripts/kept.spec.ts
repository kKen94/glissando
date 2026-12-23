import { describe, expect, it } from 'vitest';

import type { AtlasFile, AtlasFileSong } from '@models';

import { keptSongs } from '../../../scripts/atlas/kept';

const song = (change: Partial<AtlasFileSong>): AtlasFileSong => ({
  t: 'Gli anni',
  a: 0,
  y: 1995,
  l: 'it',
  f: ['pop'],
  s: ['italianPop'],
  snd: [20, 30, 40, 50, 0, 5, 1],
  m: '0040000000',
  c: 2,
  i: 'ITB009600128',
  ...change,
});

const atlas = (songs: readonly AtlasFileSong[]): AtlasFile => ({
  version: 'v1',
  built: '2026-12-15',
  credits: '',
  artists: [{ n: '883', id: 'a-883', near: [] }],
  songs,
});

describe('Given the atlas the page uses now', () => {
  it('Then a new build has each of its songs, with its details, its sound and its reading, under an id that stays', () => {
    const id = 'kept:a-883:glianni';

    expect(keptSongs(atlas([song({})]))).toEqual({
      candidates: [{ mbid: id, popularity: 100, families: ['pop'], styles: ['italianPop'], italianRadio: true }],
      metadata: {
        [id]: {
          mbid: id,
          title: 'Gli anni',
          artist: '883',
          artistMbid: 'a-883',
          area: '',
          year: 1995,
          lengthMs: null,
          isrcs: ['ITB009600128'],
        },
      },
      sound: {
        [id]: {
          valence: 0.2,
          energy: 0.3,
          danceability: 0.4,
          acousticness: 0.5,
          instrumentalness: 0,
          speechiness: 0.05,
          mode: 1,
        },
      },
      lyrics: { [id]: 'missing' },
      ratings: { [id]: { v: '0040000000', c: 2, l: 'it' } },
    });
  });

  it('Then a song with no words stays so, and one with no code has none', () => {
    const kept = keptSongs(atlas([song({ l: 'none', i: '' })]));

    expect(Object.values(kept.lyrics)).toEqual(['instrumental']);
    expect(Object.values(kept.metadata).map(({ isrcs }) => isrcs)).toEqual([[]]);
  });

  it('Then a row with no artist or no sound is left out, as the page does', () => {
    expect(keptSongs(atlas([song({ a: 7 }), song({ snd: [] })])).candidates).toEqual([]);
  });
});
