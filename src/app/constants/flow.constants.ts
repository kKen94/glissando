import type { Flow, Screen } from '@models';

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
} as const satisfies Readonly<Record<string, Screen>>;

/**
 * The steps of each way through the page, as the dots of the top bar show them. The first visit starts from the
 * welcome screen; a person who has made a playlist before starts from the moods.
 */
export const FLOWS = {
  spotify: ['start', 'key', 'genres', 'details', 'feel', 'goal', 'playlist'],
  atlas: ['start', 'genres', 'details', 'feel', 'goal', 'playlist'],
  friend: ['genres', 'details', 'feel', 'goal', 'playlist'],
  returning: ['feel', 'goal', 'playlist'],
} as const satisfies Readonly<Record<Flow, readonly Screen[]>>;

/** The sizes of a playlist: the fewest songs that still glide, the usual one, and the most the atlas can fill. */
export const PLAYLIST_SIZE = { min: 6, standard: 20, max: 50 } as const;

/** The length of an average song, to tell how long a playlist lasts before its songs are known. */
export const MINUTES_PER_SONG = 4;

/** The minutes of an hour, to say how long a playlist lasts. */
export const MINUTES_PER_HOUR = 60;
