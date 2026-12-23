import type { SoundLine, WordsLine } from '@models';

/** The features of the sound, in the order the atlas keeps them. */
export const SOUND_FEATURES = [
  'valence',
  'energy',
  'danceability',
  'acousticness',
  'instrumentalness',
  'speechiness',
  'mode',
] as const;

/**
 * The level of each face, in the order of MOODS, in a song whose words were read: a start, then what it gains for each
 * level the words give the same face, for the valence of the sound and for its energy. A cheerful sound raises joy and
 * lowers sadness, a loud one raises power and tension and lowers the calm faces. "Gli anni" by 883 sounds cheerful,
 * valence 0.61 and energy 0.86, and comes out nostalgic for its words.
 *
 * Learned on 23 December 2026 from 534 well-known songs, each given one to four faces from memory before looking at its
 * levels, with the few songs of the rare faces counting more. Tried on artists it had not learned from, the strongest
 * face was one of the song's 87% of the times; with one weight for the words of every face, 81%.
 */
export const WORDS_LEVELS: readonly WordsLine[] = [
  [0.47, 0.71, -0.53, -0.99],
  [0.96, 0.67, -0.84, -0.66],
  [0.87, 0.63, -0.24, -0.66],
  [0.62, 0.68, -0.75, -0.94],
  [0.34, 0.6, 0.5, -0.79],
  [0.18, 0.52, 0.31, -0.47],
  [0.41, 0.44, -0.45, -0.08],
  [-0.6, 0.59, 1.46, 0.36],
  [-0.53, 0.49, -0.02, 1.67],
  [-0.44, 0.58, -0.35, 1.05],
];

/**
 * The level of each face, in the order of MOODS, from the sound alone: a start, then a number for each of
 * {@link SOUND_FEATURES}. Learned the same way from 785 songs, 251 of them with no words or with words nobody read. On
 * those the strongest face was right 59% of the times, against 42% for a formula taken from the research on sound and
 * mood: the sound alone says much less than the words.
 */
export const SOUND_LEVELS: readonly SoundLine[] = [
  [1.4, -0.75, -0.87, -0.08, -0.54, -0.61, -0.45, -0.1],
  [1.94, -1.09, -0.73, 0.2, -0.25, -0.81, -1.32, -0.1],
  [1.08, -0.1, -0.71, -0.01, 0.16, -0.27, -0.99, 0.07],
  [1.36, -0.93, -0.61, 0.27, 0.16, -0.98, -1.19, 0.14],
  [0.85, -0.07, -1.47, 0.67, 0.01, 0.6, -0.12, 0.06],
  [1.67, -0.52, -1, -0.65, -0.45, 0.6, 0.1, -0.21],
  [0.59, -0.39, 0.27, -0.64, -0.02, 0.24, -0.51, 0.13],
  [-1.29, 2.21, 0.37, 0.9, 0.53, 0.01, 1.2, 0.25],
  [0.18, -0.02, 1.66, -0.36, -0.17, 0.01, 0.86, -0.09],
  [0.65, -0.67, 1.29, -0.56, -0.21, 0.44, 0.72, -0.27],
];

/**
 * How much the words count, from the sound alone at 0 to {@link WORDS_LEVELS} at 1, by how sure the reader was: not at
 * all, fairly, sure. Even a fairly sure reading was right 81% of the times, where the sound alone was at 64%.
 */
export const WORDS_TRUST = [0.5, 0.9, 1] as const;

/**
 * How much of that is left when the words are neither in the language of the page nor in English: they reach the person
 * a little less. A choice, not a measure: the songs were judged knowing what their words say.
 */
export const WORDS_FOREIGN = 0.8;

/** The atlas writes the levels of the words in halves, so two readers who differ by one level meet halfway: 5 is 2.5. */
export const WORDS_DIGITS_PER_LEVEL = 2;

/**
 * How sure a mood is, from 0 to 1: from the sound alone, of music with no words, and the least of a read song. Music
 * with no words is a little surer than a song nobody read, as no words can say something else, and no more than that:
 * a slow, quiet piece sounds sad to the numbers, and is often only calm.
 */
export const MOOD_CONFIDENCE = { sound: 0.4, instrumental: 0.55, read: 0.4 } as const;
