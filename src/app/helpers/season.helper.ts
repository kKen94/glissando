import { CHRISTMAS_SEASON, CHRISTMAS_TITLE } from '@constants';
import type { AtlasSong } from '@models';

/**
 * Whether a song is of Christmas, by its title.
 *
 * @param title The title, in any language.
 * @returns Whether it says so.
 */
export const isChristmasTitle = (title: string): boolean => CHRISTMAS_TITLE.test(title);

/**
 * Whether Christmas songs are welcome on a day.
 *
 * @param day A moment of the day, in the person's own time zone.
 * @returns Whether it falls between the first of December and the sixth of January.
 */
export const isChristmasTime = (day: Date): boolean => {
  const { from, to } = CHRISTMAS_SEASON;
  return (
    (day.getMonth() === from.month && day.getDate() >= from.day) ||
    (day.getMonth() === to.month && day.getDate() <= to.day)
  );
};

/**
 * The songs that suit the time of the year: no "Jingle Bells" in July.
 *
 * @param songs The songs to choose from.
 * @param day When the playlist is made, in the person's own time zone.
 * @returns The songs, without those of Christmas in the rest of the year.
 */
export const inSeason = (songs: readonly AtlasSong[], day: Date): readonly AtlasSong[] =>
  isChristmasTime(day) ? songs : songs.filter(song => !isChristmasTitle(song.title));
