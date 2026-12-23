import { describe, expect, it } from 'vitest';

import { ATLAS_PLAN } from '@constants';
import { songsOfPiece } from '@helpers';
import type { SoundFeatures } from '@models';

import type { AtlasArtist, AtlasRow } from '../../../scripts/atlas/atlas-build.model';
import { cutAtlas } from '../../../scripts/atlas/pieces';

const SOUND: SoundFeatures = {
  valence: 0,
  energy: 1,
  danceability: 1 / 63,
  acousticness: 0.5,
  instrumentalness: 0,
  speechiness: 0,
  mode: 1,
};

const song = (title: string, change: Partial<AtlasRow> = {}): AtlasRow => ({
  title,
  credit: 'Mina',
  year: 1968,
  language: 'it',
  sound: SOUND,
  levels: '0040000000',
  known: 2,
  isrc: 'ITB000000001',
  listeners: 0,
  famous: false,
  ...change,
});

/** An artist with so many songs in a language. */
const artist = (id: string, songs: number, change: Partial<AtlasArtist> = {}, language = 'it'): AtlasArtist => ({
  id,
  name: `Artist ${id}`,
  families: ['pop'],
  styles: [],
  listens: 0,
  near: [],
  songs: Array.from({ length: songs }, (_, place) => song(`Song ${place}`, { language, credit: `Artist ${id}` })),
  ...change,
});

/** The artists of each piece, by their ids, the most listened first; the order of the pieces says nothing. */
const artistsOf = (artists: readonly AtlasArtist[]): Set<string> =>
  new Set(cutAtlas(artists, '2026-12-23').pieces.map(piece => piece.artists.id.join(' ')));

describe('Given the artists of a new atlas', () => {
  it('Then the page reads back every song with its details, its sound, its reading and its language', () => {
    const mina = artist('mina', 0, {
      name: 'Mina',
      styles: ['classicRock'],
      songs: [
        song('Uno'),
        song('Due', { credit: 'Mina & Lucio', year: null, language: 'pt', levels: '', known: 0, isrc: '' }),
        song('Tre', { language: 'none' }),
      ],
    });
    const { index, pieces } = cutAtlas([mina], '2026-12-23');
    const songs = pieces.flatMap(piece => songsOfPiece(index, piece));

    expect(songs.map(({ title, artist: credit, artistId, isrc }) => [title, credit, artistId, isrc])).toEqual([
      ['Uno', 'Mina', 'mina', 'ITB000000001'],
      ['Due', 'Mina & Lucio', 'mina', ''],
      ['Tre', 'Mina', 'mina', 'ITB000000001'],
    ]);
    expect(songs.map(({ decade, lyrics, read, families, styles }) => [decade, lyrics, read, families, styles])).toEqual(
      [
        [1960, 'it', true, ['pop'], ['classicRock']],
        [null, null, false, ['pop'], ['classicRock']],
        [1960, 'none', true, ['pop'], ['classicRock']],
      ],
    );
    expect(pieces[0]?.songs.snd.slice(0, 7)).toBe('A_BgAA1');
    expect(index).toMatchObject({
      version: '',
      built: '2026-12-23',
      pieces: [{ n: 3, f: { pop: 3 }, s: { classicRock: 3 }, d: { 1960: 2 }, l: { it: 1, none: 1 } }],
    });
  });

  it('Then each song has its tenth among those of its language, by how many people listen to it', () => {
    const inEnglish = Array.from({ length: 20 }, (_, place) =>
      song(`En ${place}`, { language: 'en', listeners: place }),
    );
    const inItalian = [40, 30, 20, 10].map(listeners => song(`It ${listeners}`, { listeners }));
    const { pieces } = cutAtlas([artist('both', 0, { songs: [...inEnglish, ...inItalian] })], '2026-12-23');

    expect(pieces[0]?.songs.h).toBe('00112233445566778899' + '7520');
  });

  it('Then a song with an article on Wikipedia counts as well known, however few people of ListenBrainz play it', () => {
    const songs = Array.from({ length: 10 }, (_, place) =>
      song(`Song ${place}`, { listeners: place, famous: place === 0 || place === 9 }),
    );
    const { pieces } = cutAtlas([artist('mina', 0, { songs })], '2026-12-23');

    expect(pieces[0]?.songs.h).toBe(`${ATLAS_PLAN.known.tenth}123456789`);
  });

  it('Then the index lists the artists with a song, the most listened first, and the genres they have, each once', () => {
    const { index } = cutAtlas(
      [
        artist('less', 1, { listens: 10 }),
        artist('empty', 0, { listens: 99 }),
        artist('more', 1, { listens: 50, families: ['rock'] }),
        artist('last', 1, { listens: 5 }),
      ],
      '2026-12-23',
    );

    expect(index.artists.n).toEqual(['Artist more', 'Artist less', 'Artist last']);
    expect(index.genres).toEqual([
      { f: ['rock'], s: [] },
      { f: ['pop'], s: [] },
    ]);
    expect(index.artists.g).toEqual([0, 1, 1]);
  });

  it('Then the neighbours of an artist are the closest ones of the atlas, each once, never itself, so many at most', () => {
    const others = Array.from({ length: ATLAS_PLAN.pieces.near + 3 }, (_, place) =>
      artist(`n${place}`, 1, { listens: 50 - place }),
    );
    const near = ['self', 'n0', 'n0', 'gone', ...others.slice(1).map(({ id }) => id)];
    const { index, pieces } = cutAtlas([artist('self', 1, { listens: 99, near }), ...others], '2026-12-23');
    const names = pieces[0]?.artists.near[0]?.map(place => index.artists.n[place]);

    expect(names).toEqual(others.slice(0, ATLAS_PLAN.pieces.near).map(({ name }) => name));
    expect(pieces[0]?.artists.near[1]).toEqual([]);
  });
});

describe('Given the pieces the atlas is cut in', () => {
  const { least, most } = ATLAS_PLAN.pieces;

  it('Then the artists of one language with the same families go together, in whatever order they list them', () => {
    expect(
      artistsOf([
        artist('it-pop', least, { families: ['pop', 'rock'], listens: 5 }),
        artist('en-pop', least, { families: ['pop', 'rock'], listens: 4 }, 'en'),
        artist('it-pop-2', 1, { families: ['rock', 'pop'], listens: 3 }),
        artist('it-jazz', least, { families: ['jazz'], listens: 2 }),
      ]),
    ).toEqual(new Set(['it-pop it-pop-2', 'en-pop', 'it-jazz']));
  });

  it('Then a small group joins the one of its language that has most of its families, and stays alone without any', () => {
    expect(
      artistsOf([
        artist('it-rock', least, { families: ['rock'], listens: 5 }),
        artist('it-jazz', least, { families: ['jazz'], listens: 4 }),
        artist('it-few', 3, { families: ['jazz'], styles: ['bebop'], listens: 3 }),
        artist('it-both', 2, { families: ['jazz', 'soul'], listens: 2 }),
        artist('fr-few', 1, { families: ['jazz'], listens: 1 }, 'fr'),
      ]),
    ).toEqual(new Set(['it-rock', 'it-jazz it-few it-both', 'fr-few']));
  });

  it('Then a large group is cut in pieces of about so many songs, and the first has the most listened artists', () => {
    const artists = Array.from({ length: 30 }, (_, place) => artist(`a${place}`, most / 10, { listens: 100 - place }));
    const { index } = cutAtlas([...artists].reverse(), '2026-12-23');

    expect(index.pieces.map(({ n, best }) => [n, best])).toEqual([
      [most, true],
      [most, false],
      [most, false],
    ]);
    expect(index.artists.p).toEqual(artists.map((_, place) => Math.floor(place / 10)));
  });
});
