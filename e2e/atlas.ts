import type { Page } from '@playwright/test';

import type { AtlasFile, AtlasFileSong } from '@models';

import { RECORDINGS } from './open-data';

/**
 * Adds songs by one artist to the atlas the page downloads, with the sound of the invented recordings of the open
 * services, which fits a way from sad to calm closely: a playlist along that way takes at least one of them, whatever
 * songs the real atlas holds.
 *
 * @param page The page.
 * @param artist The artist.
 * @param titles The titles, one for each invented sound: the start, the middle and the end of the way.
 */
export const addToAtlas = async (page: Page, artist: string, titles: readonly string[]): Promise<void> => {
  await page.route(
    url => /\/atlas\/[0-9a-f]+\.json$/.test(url.pathname),
    async route => {
      const response = await route.fetch();
      const atlas = (await response.json()) as AtlasFile;
      const added: AtlasFileSong[] = titles.map((title, index) => {
        const { sound } = RECORDINGS[index % RECORDINGS.length] as (typeof RECORDINGS)[number];
        return {
          t: title,
          a: atlas.artists.length,
          y: null,
          l: 'en',
          f: ['rock'],
          s: [],
          snd: [sound.valence, sound.energy, sound.danceability, sound.acousticness, 0, 0]
            .map(value => Math.round(value * 100))
            .concat(sound.mode),
          m: '',
          c: 0,
          i: '',
        };
      });
      const json: AtlasFile = {
        ...atlas,
        artists: [...atlas.artists, { n: artist, id: 'e2e-artist', near: [] }],
        songs: [...atlas.songs, ...added],
      };
      await route.fulfill({ response, json });
    },
  );
};
