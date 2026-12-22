import { MOODS, NEUTRAL_COLOR, NO_MOODS, TOP_LEVEL } from '@constants';
import type { MoodLevels } from '@models';

/**
 * Whether a list of levels has at least one face picked.
 *
 * @param levels Levels in the order of {@link MOODS}.
 * @returns Whether any level is above 0.
 */
export const hasMood = (levels: MoodLevels): boolean => levels.some(level => level > 0);

/**
 * The strongest faces of a list of levels, for a playlist name such as "😢 → 😌".
 *
 * @param levels Levels in the order of {@link MOODS}.
 * @param count How many faces at most.
 * @returns The emojis, strongest first; on a tie the one earlier in the scale comes first.
 */
export const strongestFaces = (levels: MoodLevels, count = 2): string =>
  MOODS.map((mood, index) => ({ emoji: mood.emoji, level: levels[index] ?? 0, index }))
    .filter(face => face.level > 0)
    .sort((a, b) => b.level - a.level || a.index - b.index)
    .slice(0, count)
    .map(face => face.emoji)
    .join('');

/**
 * The face a song shows at a stop: its strongest. On a tie, the one its stop is most about, so a song as sad as it is
 * nostalgic shows 😢 on the way through sadness and 🥹 on the way through nostalgia; then the one earlier in the scale.
 *
 * @param song The song's levels, in the order of {@link MOODS}.
 * @param stop The levels of the song's stop, possibly between two whole levels.
 * @returns The place of the face in {@link MOODS}; for a song with no level above 0, the face its stop is most about.
 */
export const shownFace = (song: MoodLevels, stop: readonly number[]): number =>
  MOODS.map((_, face) => ({ face, own: song[face] ?? 0, stop: stop[face] ?? 0 })).reduce((best, next) =>
    next.own > best.own || (next.own === best.own && next.stop > best.stop) ? next : best,
  ).face;

/**
 * The emoji of the face a song shows at a stop: see {@link shownFace}.
 *
 * @param song The song's levels, in the order of {@link MOODS}.
 * @param stop The levels of the song's stop, possibly between two whole levels.
 * @returns The emoji.
 */
export const songFace = (song: MoodLevels, stop: readonly number[]): string =>
  (MOODS[shownFace(song, stop)] as (typeof MOODS)[number]).emoji;

/**
 * The color of a mood: the colors of its faces, mixed by their levels.
 *
 * @param levels Levels in the order of {@link MOODS}.
 * @returns A CSS color, or {@link NEUTRAL_COLOR} when no face is picked.
 */
export const moodColor = (levels: MoodLevels): string => {
  let red = 0;
  let green = 0;
  let blue = 0;
  let weight = 0;
  MOODS.forEach((mood, index) => {
    const level = levels[index] ?? 0;
    if (level > 0) {
      const value = Number.parseInt(mood.color.slice(1), 16);
      red += (value >> 16) * level;
      green += ((value >> 8) & 0xff) * level;
      blue += (value & 0xff) * level;
      weight += level;
    }
  });
  return weight === 0
    ? NEUTRAL_COLOR
    : `rgb(${Math.round(red / weight)}, ${Math.round(green / weight)}, ${Math.round(blue / weight)})`;
};

/**
 * The levels of a mood, read back from storage.
 *
 * @param value A stored value.
 * @returns The levels, or {@link NO_MOODS} when the value is not one level for each face.
 */
export const levelsOf = (value: unknown): MoodLevels =>
  Array.isArray(value) &&
  value.length === MOODS.length &&
  value.every(level => Number.isInteger(level) && level >= 0 && level <= TOP_LEVEL)
    ? value.map(Number)
    : NO_MOODS;
