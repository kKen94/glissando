/**
 * The ten faces a person picks moods with: the nine of GEMS, the Geneva Emotional Music Scale, plus "down", the mood
 * people most want to leave. The order is the scale's, from down to tension, and every list of levels follows it.
 */
export const MOODS = [
  { id: 'down', emoji: '😞', color: '#7d8aa3', name: 'moods.down' },
  { id: 'sadness', emoji: '😢', color: '#3d7be0', name: 'moods.sadness' },
  { id: 'nostalgia', emoji: '🥹', color: '#d9973a', name: 'moods.nostalgia' },
  { id: 'tenderness', emoji: '🥰', color: '#f06a9b', name: 'moods.tenderness' },
  { id: 'peace', emoji: '😌', color: '#35b59a', name: 'moods.peace' },
  { id: 'elsewhere', emoji: '✨', color: '#8f6cf3', name: 'moods.elsewhere' },
  { id: 'wonder', emoji: '🤩', color: '#19b4e6', name: 'moods.wonder' },
  { id: 'joy', emoji: '😄', color: '#f2bd12', name: 'moods.joy' },
  { id: 'power', emoji: '💪', color: '#ff6a2b', name: 'moods.power' },
  { id: 'tension', emoji: '😬', color: '#d8264f', name: 'moods.tension' },
] as const;

/** How much of each face, in the order of {@link MOODS}: 0 none, 1 a little, 2 a lot, 3 very much. */
export type MoodLevels = readonly number[];

/** The highest level of a face. */
export const TOP_LEVEL = 3;

/** The name of each level, as a translation key, from 0 to {@link TOP_LEVEL}. */
export const LEVEL_NAMES = ['moods.level.0', 'moods.level.1', 'moods.level.2', 'moods.level.3'] as const;

/** No face picked yet. */
export const NO_MOODS: MoodLevels = MOODS.map(() => 0);

/** The color of a mood with no face picked, such as the band of a playlist that has none. */
export const NEUTRAL_COLOR = '#9b99a8';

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
