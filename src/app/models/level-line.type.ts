/** How the level of a face follows the sound of a song: where it starts, then a number for each of `SOUND_FEATURES`. */
export type SoundLine = readonly [start: number, ...features: number[]];

/** How the level of a face follows how strongly listeners feel it: where it starts, and what each level felt adds. */
export type FeltLine = readonly [start: number, felt: number];
