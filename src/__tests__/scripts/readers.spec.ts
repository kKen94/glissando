import { describe, expect, it } from 'vitest';

import type { ArtistReading, Chosen, SeedArtist } from '../../../scripts/atlas/atlas-build.model';
import { artistsToRead, songsToRead, withReadings } from '../../../scripts/atlas/readers';
import { SOUND, chosen } from '../_chosen';

describe('Given the songs to give the readers', () => {
  it('Then they are the songs with a sound that no reader has rated yet, each with a key that leads to its id', () => {
    const songs = ['m1', 'm2', 'm3', 'm4', 'm5'].map(mbid => chosen(mbid));
    const { keys, lines } = songsToRead(
      songs,
      { m1: SOUND, m2: SOUND, m3: null, m5: SOUND },
      { m1: { v: '0000000404', c: 2, l: 'it' } },
    );

    expect(Object.keys(keys)).toEqual(['n00001', 'n00002']);
    expect(Object.values(keys).sort()).toEqual(['m2', 'm5']);
    expect(lines.map(line => line.split(' | ').slice(0, 2))).toEqual(
      Object.entries(keys).map(([key, mbid]) => [key, `Song ${mbid}`]),
    );
  });

  it('Then a line has the title, the artist, the genres or else the families, and the sound, each field on its own', () => {
    const lineOf = (change: Partial<Chosen>, sound = SOUND): string | undefined =>
      songsToRead([chosen('m1', change)], { m1: sound }, {}).lines[0];

    expect([
      lineOf({ styles: ['italoDisco', 'classicRock'] }),
      lineOf({ title: 'One | two\nthree', families: ['hiphop'] }, { ...SOUND, mode: 0 }),
      lineOf({ families: [] }),
    ]).toEqual([
      'n00001 | Song m1 | Lucio Dalla | italo disco, classic rock | 20 30 40 50 0 5 major',
      'n00001 | One / two / three | Lucio Dalla | hiphop | 20 30 40 50 0 5 minor',
      'n00001 | Song m1 | Lucio Dalla | ? | 20 30 40 50 0 5 major',
    ]);
  });

  it('Then the songs of an artist are not one after the other, or a reader would give them all the same levels', () => {
    const songs = Array.from({ length: 200 }, (_, place) =>
      chosen(`m${place}`, { artist: `Artist ${Math.floor(place / 20)}` }),
    );
    const { lines } = songsToRead(songs, Object.fromEntries(songs.map(({ mbid }) => [mbid, SOUND])), {});
    const artists = lines.map(line => line.split(' | ')[2]);

    expect(artists.filter((artist, place) => artist === artists[place + 1]).length).toBeLessThan(40);
  });
});

describe('Given the artists and what the readers said of them', () => {
  /** An artist whose neighbours play pop: Italian; what changes says otherwise. */
  const artist = (mbid: string, change: Partial<SeedArtist> = {}): SeedArtist => ({
    mbid,
    name: `Artist ${mbid}`,
    italian: true,
    families: ['pop'],
    styles: ['dancePop'],
    listens: 5000,
    rare: false,
    ...change,
  });
  const reading = (change: Partial<ArtistReading> = {}): ArtistReading => ({
    families: ['songwriters'],
    styles: ['italianSongwriters'],
    c: 2,
    ...change,
  });

  it('Then the Italian ones nobody told go to a reader, with the songs people listen to most', () => {
    const songs = [10, 40, 30, 20].map((listens, place) =>
      chosen(`m${place}`, { artistMbid: 'a1', title: `Title | ${listens}`, listens }),
    );
    const { keys, lines } = artistsToRead(
      [artist('a1'), artist('a2'), artist('a3'), artist('us1', { italian: false })],
      songs,
      { a3: reading() },
    );

    expect(Object.keys(keys)).toEqual(['a0001', 'a0002']);
    expect(Object.values(keys).sort()).toEqual(['a1', 'a2']);
    expect(lines.map(line => line.split(' | ').slice(1).join(' | ')).sort()).toEqual([
      'Artist a1 | Title / 40; Title / 30; Title / 20',
      'Artist a2 | ?',
    ]);
  });

  it('Then one the reader knew has the genres it told, and the others keep theirs', () => {
    const artists = withReadings([artist('known'), artist('unknown'), artist('unsure'), artist('unread')], {
      known: reading(),
      unknown: reading({ families: [], styles: [], c: 0 }),
      unsure: reading({ families: [], styles: [], c: 1 }),
    });

    expect(artists.map(({ mbid, families, styles }) => [mbid, families, styles])).toEqual([
      ['known', ['songwriters'], ['italianSongwriters']],
      ['unknown', ['pop'], ['dancePop']],
      ['unsure', ['pop'], ['dancePop']],
      ['unread', ['pop'], ['dancePop']],
    ]);
  });

  it('Then one that makes music for a scene of hate stays out', () => {
    expect(withReadings([artist('a1')], { a1: reading({ out: true }) })).toEqual([]);
  });
});
