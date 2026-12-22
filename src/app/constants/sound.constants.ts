import type { SoundFace } from '@models';

/**
 * How wide each face's home is on the map of valence and energy: a song 0.2 away scores 0.61 of the full face, one 0.4
 * away almost nothing.
 */
export const SOUND_SIGMA = 0.2;

/** Above this share of spoken words, the sound tells less of the mood, and its levels halve. */
export const SPOKEN_LIMIT = 0.66;

/**
 * Each face as the sound sees it, in the order of MOODS. A face scores 1 at its home point and less farther away; the
 * modifiers then raise or lower it, and the cap limits what the sound alone may claim. Wonder has no home: the
 * research found that the sound cannot tell it (correlations .07 to .19). Nostalgia sits on the calm, mildly pleasant
 * side (Trost and others; Hennessy and others, 2024). Home points and caps come from the research on GEMS and
 * Spotify's valence and energy, as first values to tune on the person's own labels.
 */
export const SOUND_FACES: readonly SoundFace[] = [
  { home: [0.05, 0.1], cap: 1, base: 1 },
  { home: [0.2, 0.3], cap: 3, base: 1, mode: { prefers: 0, otherwise: 0.85 } },
  { home: [0.5, 0.35], cap: 1, base: 0.6, plus: { acousticness: 0.4 } },
  {
    home: [0.68, 0.32],
    cap: 2,
    base: 0.6,
    plus: { acousticness: 0.4 },
    minus: { instrumentalness: 0.5 },
    mode: { prefers: 1, otherwise: 0.85 },
  },
  { home: [0.62, 0.18], cap: 3, base: 0.7, plus: { quiet: 0.3 } },
  { home: [0.55, 0.22], cap: 1, base: 0.3, plus: { instrumentalness: 0.7 } },
  { home: null, cap: 0, base: 0 },
  {
    home: [0.8, 0.7],
    cap: 3,
    base: 0.75,
    plus: { danceability: 0.25 },
    mode: { prefers: 1, otherwise: 0.85 },
  },
  {
    home: [0.55, 0.92],
    cap: 3,
    base: 1,
    minus: { acousticness: 0.5 },
    mode: { prefers: 0, otherwise: 0.9 },
  },
  {
    home: [0.2, 0.85],
    cap: 3,
    base: 1,
    minus: { acousticness: 0.3 },
    mode: { prefers: 0, otherwise: 0.85 },
  },
];

/**
 * How much the words count against the sound, for every face, when the reading of the words is sure and in the person's
 * language. Tuned on 550 well-known songs, each given its faces from memory before looking at its levels. The face shown
 * suits 54% of them from the sound alone, 71% with the first weights, which went from 0.3 for power and peace to 0.7 for
 * down and nostalgia, and 80% with this one; a higher one adds nothing.
 */
export const WORDS_WEIGHT = 0.8;

/**
 * The faces a song can have in its sound without a word of it: words that do not speak of joy or power lower the level
 * of the sound only this much, while words that do raise it as much as any other face. "We Will Rock You" is strong for
 * its words, a dance song with a love story is still joyful.
 */
export const SOUND_HOLDS = { faces: ['joy', 'power'], weight: 0.4 } as const;

/** The faces whose words win when the reading is sure and far from the sound: the sound may move them by 1 at most. */
export const WORDS_WIN = ['down', 'sadness', 'nostalgia', 'tenderness', 'joy'] as const;

/**
 * The most of these faces the most excited song can have; the less energy it has, the more it can, up to the top level.
 * Words of peace over a dance beat do not make a calm song, while a song about feeling down may be a loud one.
 */
export const CALM_LIMIT = { down: 1, peace: 0.5 } as const;

/** How much the words reach a person in their own language, in English, or in another language. */
export const WORDS_UNDERSTOOD = { own: 1, english: 0.85, other: 0.6 } as const;

/** Above this, the words are sure enough to win: see {@link WORDS_WIN}. */
export const WORDS_SURE = 0.6;

/** The atlas writes the levels of the words in halves, so two readers who differ by one level meet halfway: 5 is 2.5. */
export const WORDS_DIGITS_PER_LEVEL = 2;

/**
 * How sure a mood is, from 0 to 1: from the sound alone, of music with no words, and the least of a read song. Music
 * with no words is a little surer than a song nobody read, as no words can say something else, and no more than that:
 * a slow, quiet piece sounds sad to the numbers, and is often only calm.
 */
export const MOOD_CONFIDENCE = { sound: 0.4, instrumental: 0.55, read: 0.4 } as const;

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
