/** The decades a person can prefer, each with its name as a translation key. */
export const DECADES = [
  { id: 1960, name: 'details.decade.1960' },
  { id: 1970, name: 'details.decade.1970' },
  { id: 1980, name: 'details.decade.1980' },
  { id: 1990, name: 'details.decade.1990' },
  { id: 2000, name: 'details.decade.2000' },
  { id: 2010, name: 'details.decade.2010' },
  { id: 2020, name: 'details.decade.2020' },
] as const;

/** A decade of {@link DECADES}, as its first year. */
export type Decade = (typeof DECADES)[number]['id'];

/** The languages of the lyrics a person can prefer; `none` is instrumental music. */
export const LYRICS = [
  { id: 'it', name: 'details.lyrics.it' },
  { id: 'en', name: 'details.lyrics.en' },
  { id: 'es', name: 'details.lyrics.es' },
  { id: 'fr', name: 'details.lyrics.fr' },
  { id: 'de', name: 'details.lyrics.de' },
  { id: 'none', name: 'details.lyrics.none' },
] as const;

/** A language of {@link LYRICS}. */
export type Lyrics = (typeof LYRICS)[number]['id'];

/** How many favorite artists a person can name. */
export const MAX_ARTISTS = 3;

/**
 * Narrows any value to a decade.
 *
 * @param value A stored value.
 * @returns Whether it is one of {@link DECADES}.
 */
export const isDecade = (value: unknown): value is Decade => DECADES.some(decade => decade.id === value);

/**
 * Narrows any value to a language of the lyrics.
 *
 * @param value A stored value.
 * @returns Whether it is one of {@link LYRICS}.
 */
export const isLyrics = (value: unknown): value is Lyrics => LYRICS.some(lyrics => lyrics.id === value);
