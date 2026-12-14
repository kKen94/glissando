import type { AtlasSong, Decade } from '@models';

import { isDecade, isLyrics } from './details.helper';
import { isFamilyId } from './genres.helper';

/** A decade from its first year written as text, or null when the page does not know it. */
const toDecade = (text: string): Decade | null => {
  const year = Number(text);
  return isDecade(year) ? year : null;
};

/**
 * One song of the atlas from its row: title | artist | the ten levels | families | decade | lyrics.
 *
 * @param row A row of the atlas.
 * @returns The song; a decade or a language the page does not know is missing.
 */
export const toSong = (row: string): AtlasSong => {
  const [title = '', artist = '', levels = '', families = '', decade = '', lyrics = ''] = row.split('|');
  return {
    title,
    artist,
    moods: [...levels].map(Number),
    families: families.split(',').filter(isFamilyId),
    decade: toDecade(decade),
    lyrics: isLyrics(lyrics) ? lyrics : null,
  };
};

/**
 * The key a song is remembered by, for a like or a change.
 *
 * @param song The song.
 * @returns Its title and artist, which together name one song of the atlas.
 */
export const songKey = (song: Pick<AtlasSong, 'title' | 'artist'>): string => `${song.title} — ${song.artist}`;

/**
 * A name reduced to its letters and digits, without accents or case, to compare names written in different ways:
 * "Sigur Rós" and "sigur ros" are the same artist.
 *
 * @param name A name.
 * @returns The comparable form.
 */
export const comparableName = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
