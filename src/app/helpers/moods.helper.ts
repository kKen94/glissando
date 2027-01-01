import { LEVEL_NAMES, MOODS, NEUTRAL_COLOR, NO_MOODS, PATH, TOP_LEVEL } from '@constants';
import type { MoodLevels, PickedMood } from '@models';

/**
 * Whether a list of levels has at least one face picked.
 *
 * @param levels Levels in the order of {@link MOODS}.
 * @returns Whether any level is above 0.
 */
export const hasMood = (levels: MoodLevels): boolean => levels.some(level => level > 0);

/**
 * The faces picked in a list of levels, each with the name of its level. A level that has no name counts as none.
 *
 * @param levels Levels in the order of {@link MOODS}.
 * @returns The moods, in the order of the scale.
 */
export const pickedMoods = (levels: MoodLevels): readonly PickedMood[] =>
  MOODS.flatMap(({ id, emoji, name }, index) => {
    const level = levels[index] ?? 0;
    const levelName = LEVEL_NAMES[level];
    return level > 0 && levelName !== undefined ? [{ id, emoji, name, level, levelName }] : [];
  });

/**
 * The strongest faces of a list of levels.
 *
 * @param levels Levels in the order of {@link MOODS}.
 * @param count How many faces at most.
 * @returns The moods, strongest first; on a tie the one earlier in the scale comes first.
 */
export const strongestMoods = (levels: MoodLevels, count = 2): readonly PickedMood[] =>
  // The sort keeps the order of the scale between two faces of the same level.
  [...pickedMoods(levels)].sort((a, b) => b.level - a.level).slice(0, count);

/**
 * The strongest faces of a list of levels as text, for a playlist name such as "💧 → 🪷".
 *
 * @param levels Levels in the order of {@link MOODS}.
 * @returns The emojis of {@link strongestMoods}.
 */
export const strongestFaces = (levels: MoodLevels): string =>
  strongestMoods(levels)
    .map(mood => mood.emoji)
    .join('');

/**
 * The face a song shows at a stop: its strongest. On a tie, the one its stop is most about, so a song as sad as it is
 * nostalgic shows 💧 on the way through sadness and 🌅 on the way through nostalgia; then the one earlier in the scale.
 *
 * @param song The song's levels, in the order of {@link MOODS}.
 * @param stop The levels of the song's stop, possibly between two whole levels.
 * @returns The place of the face in {@link MOODS}; for a song with no level above 0, the face its stop is most about.
 */
export const shownFace = (song: MoodLevels, stop: readonly number[]): number => {
  const least = Math.max(...song) - PATH.tie;
  let best = { face: -1, own: 0, stop: -1 };
  MOODS.forEach((_, face) => {
    const next = { face, own: song[face] ?? 0, stop: stop[face] ?? 0 };
    if (next.own >= least && (next.stop > best.stop || (next.stop === best.stop && next.own > best.own))) {
      best = next;
    }
  });
  return best.face;
};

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
