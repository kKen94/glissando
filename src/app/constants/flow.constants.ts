/** The screens of the app, each one a route of the same name. */
export const SCREENS = {
  welcome: '',
  start: 'start',
  key: 'key',
  connect: 'connect',
  genres: 'genres',
  details: 'details',
  feel: 'feel',
  goal: 'goal',
  playlist: 'playlist',
  done: 'done',
} as const;

/** One of {@link SCREENS}, as its path. */
export type Screen = (typeof SCREENS)[keyof typeof SCREENS];

/**
 * The screen an address shows.
 *
 * @param url An address of the app, such as `/genres?x=1`.
 * @returns The screen, or undefined for an address that is not one.
 */
export const screenOf = (url: string): Screen | undefined => {
  const path = url.replace(/[?#].*$/s, '').replace(/^\/+|\/+$/g, '');
  return Object.values(SCREENS).find(screen => screen === path);
};

/** How a person uses the page: with Spotify, which saves the playlist in their account, or without. */
export type Mode = 'spotify' | 'atlas';

/**
 * The steps of each way through the page, as the dots of the top bar show them. The first visit starts from the
 * welcome screen; a person who has made a playlist before starts from the moods.
 */
export const FLOWS = {
  spotify: ['start', 'key', 'genres', 'details', 'feel', 'goal', 'playlist'],
  atlas: ['start', 'genres', 'details', 'feel', 'goal', 'playlist'],
  friend: ['genres', 'details', 'feel', 'goal', 'playlist'],
  returning: ['feel', 'goal', 'playlist'],
} as const satisfies Readonly<Record<string, readonly Screen[]>>;

/** One of {@link FLOWS}. */
export type Flow = keyof typeof FLOWS;

/** The sizes of a playlist: the fewest songs that still glide, the usual one, and the most the atlas can fill. */
export const PLAYLIST_SIZE = { min: 6, standard: 20, max: 50 } as const;

/** The length of an average song, to tell how long a playlist lasts before its songs are known. */
export const MINUTES_PER_SONG = 4;
