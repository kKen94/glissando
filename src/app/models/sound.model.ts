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
