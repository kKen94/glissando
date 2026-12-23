import type { Lyrics } from '@models';

/**
 * How the script that builds the atlas finds its songs: those of the atlas before it, and the best known ones of the
 * artists people listen to. Every one of them that has a sound goes into the atlas.
 */
export const ATLAS_PLAN = {
  /**
   * The artists: those whose songs ListenBrainz counted at least so many times, far fewer for an Italian one, as few
   * people listen to them there. Then each exact genre has at least so many artists, if people tagged them with it on
   * MusicBrainz and their songs were counted at least so many times: few people of ListenBrainz play salsa or bachata,
   * and a person who picks them wants them.
   */
  artists: { italianListens: 1000, otherListens: 300_000, genre: { artists: 30, listens: 500 } },
  /**
   * Who makes music for TV series: a composer of at least so many of them on Wikidata, and of at least this share of the
   * films it made music for.
   */
  composers: { series: 5, share: 0.5 },
  /** An artist's tag counts when people gave it at least this share of the times they gave its most given tag. */
  artistTagShare: 0.25,
  /**
   * An artist nobody gave a genre takes the families and genres of at least this share of its neighbours that have one,
   * so many at most, among the closest ones: right for its first family 86 times in 100, on the artists with tags. With
   * fewer neighbours than `least` it takes none.
   */
  untagged: { looked: 25, least: 2, share: 0.5, taken: 3 },
  /**
   * Who stays out, as people who feel down use the page: an artist tagged with a music about suicide, or made to spread
   * hate; and one with at least so many songs, and this share of its own, found to be about suicide or self-harm, as the
   * others are likely to be near it. What is no music stays out too, as people play comedians among the songs: a track
   * with this much speech in its sound, such as a skit, and an artist with as large a share of tracks that are likely
   * speech.
   */
  leftOut: {
    tags: ['depressive black metal', 'dsbm', 'national socialist black metal', 'nsbm', 'rock against communism', 'rac'],
    songs: 2,
    share: 1 / 3,
    speech: { track: 0.92, likely: 0.66 },
  },
  /**
   * The songs with an article on Wikipedia: how many are kept for each of those artists, and among how many. Those of an
   * Italian artist mostly have one article, so more are looked at, and the releases they are on tell the hits; the others
   * need an article on at least five Wikipedias. However few people of ListenBrainz listen to one, it counts as in this
   * tenth at least of the songs in its language: what they play of Italy is mostly metal, not the songs Italy sings.
   */
  known: { kept: 12, italian: { articles: 1, looked: 60 }, international: { articles: 5, looked: 24 }, tenth: 7 },
  /**
   * The most listened songs of each artist: `kept` of them, each counted at least `listens` times, and past those its
   * hits, counted at least `hit` times, up to `most` in all: the eighteenth song of The Beatles has more listens than the
   * first of most artists. An artist of an exact genre with few artists gives more, and they need fewer. ListenBrainz
   * gives them only to who has a user token, with the first `looked` of each artist kept in the cache. A song with no code
   * is looked for by its title, which is slow: only those of the Italian artists and of the genres with few, the hits,
   * and so many of each of the others.
   */
  listened: {
    looked: 150,
    most: 60,
    italian: { kept: 25, listens: 100, hit: 1000 },
    genre: { kept: 40, listens: 30, hit: 5000 },
    others: { kept: 15, listens: 5000, hit: 100_000 },
    uncoded: 5,
  },
  /**
   * The songs of an artist with no sound by their code are looked for in the list of all its tracks on ReccoBeats, 50 a
   * page: up to so many pages, or so many for each song still to find when those are more.
   */
  listed: { pages: 15, each: 3 },
  /**
   * The pieces the atlas is cut in: the artists of one language with the same families go together; a group with fewer
   * songs than this joins the one most like it, and one with more is cut in pieces of about so many. Each artist lists so
   * many neighbours at most.
   */
  pieces: { least: 800, most: 2500, near: 12 },
  /**
   * The songs a reader gets, and those in each of its files: a file of 200 lines is read whole. Of an Italian artist, whose
   * line is shorter, it gets the name and so many titles, in files of so many artists.
   */
  readers: { songs: 800, file: 200, artists: 400, titles: 3 },
  /**
   * The people whose listening places the artists on the map: so many public accounts of ListenBrainz, `each` of every
   * artist asked, past the `skipped` ones who play it most and may play nothing else. Of each it takes the `most` artists
   * they play most, at least `listens` times, and leaves out who has fewer than `least`.
   */
  listeners: { wanted: 4_500, each: 3, skipped: 2, most: 300, listens: 5, least: 40 },
  /**
   * The map: `numbers` place each artist. People weigh 1 each, and so does every genre, family and language, which place
   * the artists few people play; the artists ListenBrainz finds near each one, the first `similar.most`, weigh little, as
   * a soundtrack is enough to put a singer next to a composer. A number past `widest` times its usual size is cut there.
   */
  map: { numbers: 32, turns: 10, similar: { most: 60, weight: 0.1 }, widest: 2.2 },
} as const;

/** The letters that write a number from 0 to 63 in the atlas, one for each: the share of a feature of a song's sound. */
export const SOUND_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** The letter of each language in the atlas; any other letter is a language a person cannot pick. */
export const LANGUAGE_LETTERS: Readonly<Record<string, Lyrics>> = {
  i: 'it',
  e: 'en',
  s: 'es',
  f: 'fr',
  d: 'de',
  n: 'none',
};

/**
 * How much of the atlas a playlist downloads: pieces until they hold this many songs, about 350 kB. Those where at least
 * this share of the songs suits the genres, the decades and the languages picked come first; when fewer songs than
 * `least` suit, those with some of them come too, and so do those with the most songs in the languages picked.
 */
export const ATLAS_LOAD = { songs: 12_000, least: 1_000, share: 0.2 } as const;

/** The letters that write a number of the map of the artists: from the lowest to the highest, 0 between the middle two. */
export const MAP_LETTERS = '0123456789abcdef';

/**
 * How the closeness of an artist to those a person plays or typed is read from the map. Each of the `told` they play most
 * lends its weight to the artists near it, and all of them together weigh as much as one the person typed. The closeness
 * goes by the place of an artist from the nearest on: 1 for the first, 0.87 at `near` places from it, 0.6 at 360, 0 for
 * the last, as past the first hundreds one is as far as another. The places are counted in each language, as many times
 * as the language is a part of what they play: with one in four Italian, the tenth Italian artist is at the fortieth.
 * From `piece` on, an artist brings the piece of the atlas it is in.
 */
export const CLOSENESS = { told: 100, near: 50, piece: 0.6 } as const;

/** How many people listen to a song nobody counted, as one found live, next to the others: as to the one in the middle. */
export const HEARD_UNKNOWN = 0.5;
