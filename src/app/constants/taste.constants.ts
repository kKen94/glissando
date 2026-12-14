import type { Taste } from '@models';

/** The taste before any choice: no way picked, no genres, artists, decades or languages, and a first visit. */
export const NO_TASTE: Taste = { mode: undefined, genres: {}, artists: [], decades: [], lyrics: [], returning: false };
