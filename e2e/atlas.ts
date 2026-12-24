import type { Page } from '@playwright/test';

import { MAP_LETTERS, SOUND_LETTERS } from '@constants';
import type { AtlasIndexFile, AtlasMapFile, AtlasPieceFile } from '@models';

import type { FakeAtlasOptions } from './models/fake-atlas-options.model';
import { RECORDINGS } from './open-data';

/** The sound of a song as a piece of the atlas keeps it: see `AtlasFileSongs`. */
const lettersOf = (sound: Omit<(typeof RECORDINGS)[number]['sound'], 'mode'>, mode: number): string =>
  [sound.valence, sound.energy, sound.danceability, sound.acousticness, 0, 0]
    .map(share => SOUND_LETTERS.charAt(Math.round(share * (SOUND_LETTERS.length - 1))))
    .join('') + String(mode);

/** The artists of loud songs, with three songs each: no title twice, as a playlist takes each title once. */
const BANDS = Array.from({ length: 60 }, (_, place) => `Invented Band ${place + 1}`);
const LOUD = lettersOf({ valence: 0.95, energy: 0.95, danceability: 0.9, acousticness: 0 }, 1);

/**
 * Stands in for the atlas of the page: invented rock songs, all of them loud and happy, so along a way from sad to calm
 * any song that suits comes before them; and songs by other artists if asked, with the sound of the invented recordings
 * of the open services. Nobody read any, so each is known by its sound alone, as a song found live. What these tests
 * check does not depend on the songs the real atlas holds, or on luck.
 *
 * @param page The page.
 * @param options How many artists of loud songs, and the songs to add: up to one by each artist for each invented sound,
 *   the start, the middle and the end of the way.
 */
export const fakeAtlas = async (
  page: Page,
  { loud = BANDS.length, added = [] }: FakeAtlasOptions = {},
): Promise<void> => {
  const bands = BANDS.slice(0, loud);
  const songs = [
    ...bands.flatMap((_, artist) =>
      [1, 2, 3].map(turn => ({ title: `Loud Song ${3 * artist + turn}`, artist, letters: LOUD })),
    ),
    ...added.flatMap(({ titles }, place) =>
      titles.map((title, index) => {
        const { sound } = RECORDINGS[index % RECORDINGS.length] as (typeof RECORDINGS)[number];
        return { title, artist: bands.length + place, letters: lettersOf(sound, sound.mode) };
      }),
    ),
  ];
  const artists = [...bands, ...added.map(({ artist }) => artist)];
  const index: AtlasIndexFile = {
    version: 'e2e',
    built: '2026-12-23',
    credits: '',
    genres: [{ f: ['rock'], s: [] }],
    artists: { n: artists, g: artists.map(() => 0), p: artists.map(() => 0) },
    pieces: [{ n: songs.length, f: { rock: songs.length }, s: {}, d: {}, l: { en: songs.length }, best: true }],
  };
  const piece: AtlasPieceFile = {
    artists: {
      a: artists.map((_, place) => place),
      id: artists.map((_, place) => `e2e-artist-${place}`),
      near: artists.map(() => []),
    },
    songs: {
      t: songs.map(({ title }) => title),
      a: songs.map(({ artist }) => artist),
      w: songs.map(() => ''),
      y: songs.map(() => 0),
      l: 'e'.repeat(songs.length),
      snd: songs.map(({ letters }) => letters).join(''),
      m: '-'.repeat(10 * songs.length),
      c: '0'.repeat(songs.length),
      h: '5'.repeat(songs.length),
      i: songs.map(() => ''),
    },
  };
  // The artists of loud songs at one point of the map, and those added across from them.
  const [first, last] = [MAP_LETTERS.charAt(0), MAP_LETTERS.charAt(MAP_LETTERS.length - 1)];
  const map: AtlasMapFile = { d: 1, v: artists.map((_, place) => (place < bands.length ? first : last)).join('') };
  const files: Readonly<Record<string, unknown>> = { 'index.json': index, 'map.json': map, '0.json': piece };
  await page.route(
    url => /\/atlas\/[0-9a-f]+\/\w+\.json$/.test(url.pathname),
    async route => route.fulfill({ json: files[new URL(route.request().url()).pathname.split('/').at(-1) ?? ''] }),
  );
};
