import type { Familiarity, FamilyId, TopRange } from '@models';

/** The periods a person's most played are read over: the last weeks, months and year all count. */
export const TOP_RANGES = ['short_term', 'medium_term', 'long_term'] as const satisfies readonly TopRange[];

/**
 * How many artists and songs are read for each period: the most Spotify gives in one page. The cut keeps the most
 * played and leaves out the rest, which say the least about a person.
 */
export const TOP_LIMIT = 50;

/**
 * How a person's Liked Songs are read: 50 to a request, the most Spotify gives, four requests at a time, and at most the
 * first 2,000 Spotify lists, in 40 requests. They say which artists a person likes and which songs they know already;
 * past 2,000 each song says little more, and every request counts against the key's quota.
 */
export const LIKED_READ = { page: 50, max: 2_000, concurrency: 4 } as const;

/**
 * How much a liked song counts toward the families: as much as the last of the most played. A person likes many songs,
 * so each one alone says little, and together they do not drown what the person plays most.
 */
export const LIKED_WEIGHT = 1 / TOP_LIMIT;

/** The longest the whole reading of a person's listening may take: past it, the page goes on without it. */
export const LISTENING_BUDGET_MS = 20_000;

/**
 * How the families a person's listening points to become the genres picked for them: the strongest, at most three,
 * each with at least this share of what the page recognized. More would prefer almost every song, which is the same as
 * preferring none.
 */
export const FAMILY_HINT = { max: 3, minShare: 0.15 } as const;

/**
 * The words of Spotify's genres that name each family, such as "rock" in "classic rock" or "rap" in "rap italiano".
 * A genre names a family when one of these is a whole word of it, or a run of whole words, once written in lower case,
 * without accents and with any other sign as a space; "southern rock" names two families.
 */
export const GENRE_WORDS: Readonly<Record<FamilyId, readonly string[]>> = {
  pop: ['pop', 'europop', 'italo', 'schlager', 'cantopop', 'mandopop'],
  rock: ['rock', 'grunge', 'punk', 'shoegaze', 'emo', 'britpop', 'new wave'],
  hiphop: ['hip hop', 'rap', 'trap', 'drill', 'grime', 'boom bap', 'lo fi'],
  electronic: [
    'electronic',
    'electronica',
    'electro',
    'house',
    'techno',
    'edm',
    'ambient',
    'trance',
    'dubstep',
    'drum and bass',
    'synthwave',
    'trip hop',
    'downtempo',
    'idm',
    'breakbeat',
    'eurodance',
  ],
  soul: ['soul', 'r&b', 'rnb', 'funk', 'gospel', 'disco', 'motown'],
  songwriters: [
    'singer songwriter',
    'cantautor',
    'cantautora',
    'cantautori',
    'cantautorato',
    'folk',
    'chanson',
    'acoustic',
    'americana',
    'liedermacher',
  ],
  jazz: ['jazz', 'swing', 'bebop', 'bossa nova'],
  classical: [
    'classical',
    'classica',
    'baroque',
    'opera',
    'orchestral',
    'chamber',
    'choral',
    'minimalism',
    'neoclassical',
  ],
  metal: ['metal', 'metalcore', 'deathcore', 'djent'],
  latin: ['latin', 'latino', 'reggaeton', 'salsa', 'bachata', 'cumbia', 'flamenco', 'merengue', 'tango'],
  reggae: ['reggae', 'dub', 'ska', 'dancehall'],
  blues: ['blues', 'country', 'bluegrass', 'southern rock'],
  soundtracks: ['soundtrack', 'score', 'video game', 'musical', 'broadway', 'show tunes'],
};

/** What the list says under a song that meets the person's listening, as a translation key. */
export const FAMILIARITY_TEXTS: Readonly<Record<Familiarity, string>> = {
  song: 'playlist.topSong',
  artist: 'playlist.topArtist',
};
