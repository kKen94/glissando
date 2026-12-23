import type { FeltLine, SoundLine } from '@models';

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
 * The level of each face, in the order of MOODS, from the sound alone: a start, then a number for each of
 * {@link SOUND_FEATURES}. Fitted by least squares on what listeners feel with the 3,519 songs of the atlas, then put on
 * the scale of {@link FELT_LEVELS}.
 */
export const SOUND_LEVELS: readonly SoundLine[] = [
  [1, -0.55, -0.19, -0.25, -0.11, -0.15, -0.14, -0.08],
  [1.64, -0.72, -0.58, -0.38, 0.09, -0.51, -0.8, -0.07],
  [1.56, 0, -0.72, -0.24, 0.26, -0.42, -1.37, 0.04],
  [1.32, -0.17, -0.73, -0.14, 0.36, -0.65, -1.18, 0.06],
  [1.29, -0.16, -1.14, 0, 0.22, 0.27, -0.49, 0.03],
  [1.38, -0.47, -0.37, -0.67, 0.02, 0.2, -0.59, -0.01],
  [0.92, -0.03, -0.17, -0.5, 0.08, 0.12, -0.57, 0.03],
  [-0.69, 1.61, 0.71, 0.89, 0.03, 0.09, 0.22, 0.09],
  [0.28, -0.14, 1.51, -0.47, -0.38, 0.06, 0.62, 0],
  [0.7, -0.69, 0.89, -0.58, -0.32, 0.28, 1.01, -0.11],
];

/** The atlas writes how strongly listeners feel each face from 0 to 9, three to a level: 6, most feel it clearly, is 2. */
export const FELT_PER_LEVEL = 3;

/**
 * The level of each face, in the order of MOODS, from how strongly listeners feel it: a start, then a number for each
 * level felt. A song gives joy more easily than wonder, so each face goes a quarter of the way to a scale of its own,
 * from the mean and the spread it has in the atlas. Without that a list toward down or wonder ended on songs that lead
 * with another face; all the way, a song took the face it has more than other songs, not the one people feel most.
 */
export const FELT_LEVELS: readonly FeltLine[] = [
  [0.06, 1.13],
  [0.03, 0.99],
  [-0.1, 1.01],
  [0.01, 0.98],
  [0.01, 1.01],
  [0.01, 1.05],
  [-0.02, 1.11],
  [0, 0.9],
  [-0.01, 0.96],
  [0.06, 0.98],
];

/**
 * How much of the mood of a song of the atlas comes from its sound, and the rest from what listeners feel with it. The
 * sound tells apart songs with the same digits, and corrects the reader a little: with a fifth of it, fewer songs lead
 * with the face opposite to the one people feel, 5% against 7%. With more, fewer lead with a right one: of 785 well-known
 * songs, 88% without it, 86% with a fifth, 83% with three tenths.
 */
export const SOUND_SHARE = 0.2;

/**
 * How sure a mood is, from 0 to 1: from the sound alone, and from what listeners feel, by how well the reader who
 * estimated it knew the song: not at all, only its artist or its style, the recording itself. On 320 songs
 * of a study, the first face was right for 77% of the recordings the reader knew and for 73% of the others.
 */
export const MOOD_CONFIDENCE = { sound: 0.4, felt: [0.6, 0.8, 1] } as const;
