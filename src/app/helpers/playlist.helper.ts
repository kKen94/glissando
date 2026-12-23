import { PLAYLIST_SIZE } from '@constants';
import type { Language, PlannedSong } from '@models';

/**
 * A playlist size within {@link PLAYLIST_SIZE}, rounded.
 *
 * @param size Any number of songs.
 * @returns The nearest size the page allows.
 */
export const clampSize = (size: number): number =>
  Math.min(PLAYLIST_SIZE.max, Math.max(PLAYLIST_SIZE.min, Math.round(size)));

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
