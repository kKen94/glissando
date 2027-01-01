import type { MoodId, MoodLevels, PickedMood } from '@models';

/**
 * The ten faces a person picks moods with: the nine of GEMS, the Geneva Emotional Music Scale, plus "down", the mood
 * people most want to leave. The order is the scale's, from down to tension, and every list of levels follows it. The
 * page draws them itself (`FACE_DRAWINGS`); where there is only text, such as the name of a playlist, an emoji of the same
 * shape stands for the face.
 */
export const MOODS = [
  { id: 'down', emoji: '🌧️', color: '#7d8aa3', name: 'moods.down' },
  { id: 'sadness', emoji: '💧', color: '#3d7be0', name: 'moods.sadness' },
  { id: 'nostalgia', emoji: '🌅', color: '#d9973a', name: 'moods.nostalgia' },
  { id: 'tenderness', emoji: '💗', color: '#f06a9b', name: 'moods.tenderness' },
  { id: 'peace', emoji: '🪷', color: '#35b59a', name: 'moods.peace' },
  { id: 'elsewhere', emoji: '🪐', color: '#8f6cf3', name: 'moods.elsewhere' },
  { id: 'wonder', emoji: '⭐', color: '#19b4e6', name: 'moods.wonder' },
  { id: 'joy', emoji: '☀️', color: '#f2bd12', name: 'moods.joy' },
  { id: 'power', emoji: '🔥', color: '#ff6a2b', name: 'moods.power' },
  { id: 'tension', emoji: '💥', color: '#d8264f', name: 'moods.tension' },
] as const satisfies readonly (Pick<PickedMood, 'id' | 'emoji' | 'name'> & { color: string })[];

/** The color of each mood, as the line of the welcome screen has it from one face to the next. */
export const MOOD_COLORS = Object.fromEntries(MOODS.map(({ id, color }) => [id, color])) as Record<MoodId, string>;

/** The place of the lowest face, down, in {@link MOODS}. */
export const DOWN_FACE = MOODS.findIndex(mood => mood.id === 'down');

/** The highest level of a face. */
export const TOP_LEVEL = 3;

/** The name of each level, as a translation key, from 0 to {@link TOP_LEVEL}. */
export const LEVEL_NAMES = ['moods.level.0', 'moods.level.1', 'moods.level.2', 'moods.level.3'] as const;

/** No face picked yet. */
export const NO_MOODS: MoodLevels = MOODS.map(() => 0);

/**
 * The mood of a song whose face the person corrected: their face takes the highest level the song had, `least` or more,
 * and each of the others keeps at most the `shade` of it.
 */
export const CORRECTED_MOOD = { least: 2, shade: 0.5 } as const;

/** The color of a mood with no face picked, such as the band of a playlist that has none. */
export const NEUTRAL_COLOR = '#9b99a8';
