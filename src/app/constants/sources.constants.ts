import type { FamilyId, Lyrics, OpenSource } from '@models';

/** ListenBrainz's API: radios by genre and by artist, and the details of recordings. Its data is CC0. */
export const LISTENBRAINZ_API_URL = 'https://api.listenbrainz.org/1';

/** ListenBrainz Labs: the artists that people listen to together with an artist. */
export const LISTENBRAINZ_LABS_URL = 'https://labs.api.listenbrainz.org';

/** The similar-artists algorithm of Labs, the one the research measured on Italian music. */
export const SIMILAR_ARTISTS_ALGORITHM =
  'session_based_days_7500_session_300_contribution_3_threshold_10_limit_100_filter_True_skip_30';

/** Wikidata's query service: the famous artists the atlas starts from, with their MusicBrainz ids. Its data is CC0. */
export const WIKIDATA_SPARQL_URL = 'https://query.wikidata.org/sparql';

/**
 * How long the script waits for Wikidata's query service, in milliseconds: a query may run for a minute, and wait its
 * turn before that when the service is busy.
 */
export const WIKIDATA_TIMEOUT_MS = 120_000;

/** The items and properties of Wikidata the artists of the atlas are asked by. */
export const WIKIDATA_ARTISTS = {
  /** The genre, which also gives its families to an artist with no genre among its tags on MusicBrainz. */
  genre: 'P136',
  /** How many artists one query for their genres names: the query goes in the address, which Wikidata keeps short. */
  genresBatch: 80,
  /** Italy, and the kingdom before it, as a citizenship or a country of origin. */
  italy: ['Q38', 'Q172579'],
  /** Singer-songwriter, as an occupation. */
  songwriter: 'Q488205',
  /** Television series and film, as the kinds of a work somebody composed for. */
  series: 'Q5398426',
  film: 'Q11424',
} as const;

/**
 * How the best known songs of those artists are found: the items of Wikidata that are songs, singles, musical works or
 * tracks with vocals and have an article on some Wikipedia; then their recordings, by title, on MusicBrainz.
 */
export const WIKIDATA_SONGS = {
  kinds: ['Q7366', 'Q134556', 'Q2188189', 'Q105543609', 'Q55850593'],
  /** How many artists one query names: the query goes in the address, which Wikidata keeps short. */
  artistsPerQuery: 40,
  /** How many songs one search of MusicBrainz names: it gives 100 recordings at most. */
  songsPerSearch: 12,
} as const;

/** MusicBrainz's API, to find an artist's id from a typed name. */
export const MUSICBRAINZ_API_URL = 'https://musicbrainz.org/ws/2';

/** ReccoBeats' API: the numbers of a recording's sound. */
export const RECCOBEATS_API_URL = 'https://api.reccobeats.com/v1';

/** LRCLIB's API: the words of songs, read only offline, by the script that builds the atlas. */
export const LRCLIB_API_URL = 'https://lrclib.net/api';

/** Songs shorter or longer than this are left out, in seconds: an intro, or a whole concert. */
export const SONG_SECONDS = { min: 90, max: 720 } as const;

/** The most ids one request of ReccoBeats' audio features takes. */
export const SOUND_BATCH = 40;

/** The most recordings one request of ListenBrainz details takes, so the address stays short. */
export const METADATA_BATCH = 25;

/**
 * Words that mark another version of a song, in brackets or after a dash: "Albachiara - Live" is not the song the
 * atlas means. A remaster is the same recording, and stays.
 */
export const ALTERNATE_VERSION_WORDS = [
  'live',
  'dal vivo',
  'en vivo',
  'en directo',
  'karaoke',
  'remix',
  'demo',
  'instrumental',
  'strumentale',
  'acoustic version',
  'versione',
  'version',
  'cover',
  'mix',
  'rehearsal',
  'session',
] as const;

/**
 * What a title says when it names suicide, in the languages most songs have. People who feel down read the titles of
 * their list, so a song with one stays out, whatever it is about.
 */
export const SUICIDE_TITLE = new RegExp(
  [
    'suicid|selbstmord|harakiri|\\bkill(ing)? (my|your)self\\b|\\b(i|me) wanna die\\b|\\bi want to die\\b',
    '^(voglio|vorrei) morire\\b|\\bme quiero morir\\b',
  ].join('|'),
  'i',
);

/**
 * The language a song's words are likely in, from the country of its artist, while no reader has said it: an
 * assumption, as an Italian band may sing in English.
 */
export const AREA_LANGUAGES: Readonly<Record<string, Lyrics>> = {
  Italy: 'it',
  'San Marino': 'it',
  'United Kingdom': 'en',
  England: 'en',
  Scotland: 'en',
  Wales: 'en',
  Ireland: 'en',
  'United States': 'en',
  Canada: 'en',
  Australia: 'en',
  'New Zealand': 'en',
  Jamaica: 'en',
  Spain: 'es',
  Mexico: 'es',
  Argentina: 'es',
  Colombia: 'es',
  Chile: 'es',
  Peru: 'es',
  Cuba: 'es',
  'Puerto Rico': 'es',
  Venezuela: 'es',
  'Dominican Republic': 'es',
  France: 'fr',
  Germany: 'de',
  Austria: 'de',
};

/** The open services the page asks while a playlist is made. */
export const OPEN_SOURCES = ['ListenBrainz', 'MusicBrainz', 'ReccoBeats'] as const;

/** How long the page waits for an answer of each open service, in milliseconds. */
export const OPEN_TIMEOUT_MS: Readonly<Record<OpenSource, number>> = {
  ListenBrainz: 6000,
  MusicBrainz: 8000,
  ReccoBeats: 6000,
};

/** How long the page waits for the atlas, in milliseconds: a file of about 1 MB. */
export const ATLAS_TIMEOUT_MS = 20_000;

/**
 * How the page looks for new songs while the playlist is made: at most this long in all, at most two requests at a
 * time to each service, so many songs of each typed artist's radio and of each genre's radio, and at most so many
 * radios of genres. MusicBrainz takes one request at a time, and the next one a second after its last answer at the
 * soonest: it asks for one a second at most. A MusicBrainz artist is taken only when it bears the typed name, as its
 * name or one of its other names, and matches it this well, from 0 to 100; and only when no other artist does.
 */
export const DISCOVERY = {
  budgetMs: 15_000,
  perHost: 2,
  musicBrainzGapMs: 1000,
  similarArtists: 8,
  perArtist: 4,
  perRadio: 40,
  radios: 6,
  minScore: 95,
} as const;

/** The MusicBrainz tag of each family, by which the script of the atlas tells the families of an artist. */
export const FAMILY_TAGS: Readonly<Record<FamilyId, string>> = {
  pop: 'pop',
  rock: 'rock',
  hiphop: 'hip hop',
  electronic: 'electronic',
  soul: 'soul',
  songwriters: 'singer-songwriter',
  jazz: 'jazz',
  classical: 'classical',
  metal: 'metal',
  latin: 'latin',
  reggae: 'reggae',
  blues: 'blues',
  soundtracks: 'soundtrack',
};
