import type { Taste } from '@models';

/** The taste before any choice: no way picked, no genres ever set, no artists, decades or languages, a first visit. */
export const NO_TASTE: Taste = {
  mode: undefined,
  genres: {},
  genresSet: false,
  familiesFromListening: [],
  artists: [],
  decades: [],
  lyrics: [],
  returning: false,
};
