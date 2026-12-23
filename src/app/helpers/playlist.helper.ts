import { PLAYLIST_SIZE } from '@constants';
import type { AtlasLoaded, AtlasSong, Language, PlannedSong } from '@models';

import { inSeason } from './season.helper';

/**
 * A playlist size within {@link PLAYLIST_SIZE}, rounded.
 *
 * @param size Any number of songs.
 * @returns The nearest size the page allows.
 */
export const clampSize = (size: number): number =>
  Math.min(PLAYLIST_SIZE.max, Math.max(PLAYLIST_SIZE.min, Math.round(size)));

/**
 * The chance of a list, from the moment it was made: a page opened again plans it from the same songs.
 *
 * @param made When the list was made.
 * @returns A number, the same for the same moment.
 */
export const seedOf = (made: Date): number => made.getTime() % 2_147_483_647;

/**
 * The songs to plan a playlist from: those of the atlas and those found live; without the atlas, the songs known alone.
 * After the page opens again those are the songs of the list, so a list is never planned again from fewer songs than it
 * has. Christmas songs wait for December.
 *
 * @param atlas What came of the atlas; undefined when nothing did.
 * @param known The songs known besides the atlas.
 * @param made When the playlist is made, in the person's own time zone.
 * @returns The songs.
 */
export const songsToPlan = (
  atlas: AtlasLoaded | undefined,
  known: readonly AtlasSong[],
  made: Date,
): readonly AtlasSong[] =>
  inSeason(atlas === undefined ? known : [...atlas.songs, ...known.filter(song => song.origin === 'live')], made);

/**
 * A playlist as text, to paste anywhere: the name, then each song with its link.
 *
 * @param name The playlist's name.
 * @param songs Its songs, in order.
 * @returns The text.
 */
export const playlistText = (name: string, songs: readonly PlannedSong[]): string => {
  const lines = songs.map(({ song, link }, index) => `${index + 1}. ${song.title} — ${song.artist}\n${link}`);
  return `${name}\n\n${lines.join('\n')}`;
};

/**
 * A day as the name of a playlist shows it, such as "9 Dec".
 *
 * @param date A moment of the day, in the person's own time zone.
 * @param language The page's language.
 * @returns The day and the month.
 */
export const dayName = (date: Date, language: Language): string =>
  // British English writes the day before the month, as the other four languages do.
  new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : language, { day: 'numeric', month: 'short' }).format(date);
