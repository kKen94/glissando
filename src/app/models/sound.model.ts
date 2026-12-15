/**
 * What ReccoBeats measures of a recording's sound, each from 0 to 1, as it answers them. Example: "Gli anni" by 883 has
 * valence 0.61 and energy 0.86, a pleasant and lively sound.
 */
export interface SoundFeatures {
  /** From unpleasant to pleasant. */
  readonly valence: number;
  /** From calm to excited. */
  readonly energy: number;
  readonly danceability: number;
  readonly acousticness: number;
  readonly instrumentalness: number;
  /** How much of it is spoken words. */
  readonly speechiness: number;
  /** 1 for a major key, 0 for a minor one. */
  readonly mode: number;
}

/** How a face reacts to the sound, beyond the distance from its home point: see `SOUND_FACES`. */
export interface SoundFace {
  /** The point of valence and energy where the face is strongest; null for a face the sound cannot tell. */
  readonly home: readonly [valence: number, energy: number] | null;
  /** The highest level the sound alone may give the face. */
  readonly cap: number;
  /** The modifier before the features: 1 leaves the score as it is. */
  readonly base: number;
  /** Added for each unit of a feature: `quiet` is the larger of acousticness and instrumentalness. */
  readonly plus?: Readonly<Partial<Record<'danceability' | 'acousticness' | 'instrumentalness' | 'quiet', number>>>;
  /** Taken away, as a share, for each unit of a feature. */
  readonly minus?: Readonly<Partial<Record<'acousticness' | 'instrumentalness', number>>>;
  /** The key the face prefers, and the factor for the other one. */
  readonly mode?: { readonly prefers: 0 | 1; readonly otherwise: number };
}

/** What the sound says of a song: a level for each face, and its energy. */
export interface SoundReading {
  /** One level per face, from 0 to 3, in the order of MOODS; null for a face the sound cannot tell. */
  readonly levels: readonly (number | null)[];
  readonly energy: number;
}
