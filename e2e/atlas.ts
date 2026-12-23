import type { Page } from '@playwright/test';

import type { AtlasFile, AtlasFileSong } from '@models';

import type { AddedSongs } from './models/added-songs.model';
import { RECORDINGS } from './open-data';

/**
 * Takes the words of every song away from the atlas the page downloads, so each one is known by its sound alone, and
 * adds songs by one artist if asked, with the sound of the invented recordings of the open services. A song read by
 * nobody has its mood in doubt, more than one found live or by an artist the person plays: one of these reaches the
 * playlist whatever songs the real atlas holds, and whatever luck they have.
 *
 * @param page The page.
 * @param added The songs to add: up to one for each invented sound, the start, the middle and the end of the way.
 */
export const plainAtlas = async (page: Page, added?: AddedSongs): Promise<void> => {
  await page.route(
    url => /\/atlas\/[0-9a-f]+\.json$/.test(url.pathname),
    async route => {
      const response = await route.fetch();
      const atlas = (await response.json()) as AtlasFile;
      const songs: AtlasFileSong[] = (added?.titles ?? []).map((title, index) => {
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
        artists: [...atlas.artists, ...(added ? [{ n: added.artist, id: 'e2e-artist', near: [] }] : [])],
        songs: [...atlas.songs.map(song => ({ ...song, m: '', c: 0 as const })), ...songs],
      };
      await route.fulfill({ response, json });
    },
  );
};
