/** How the level of a face follows the words and the sound of a song: where it starts, and what each adds or takes. */
export type WordsLine = readonly [start: number, words: number, valence: number, energy: number];

/** How the level of a face follows the sound alone: where it starts, then a number for each of `SOUND_FEATURES`. */
export type SoundLine = readonly [start: number, ...features: number[]];
