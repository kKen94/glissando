/**
 * How the script that builds the atlas finds its songs: those of the atlas before it, the most popular ones of the radio
 * of each genre and of each Italian radio, and the best known ones of each famous artist. Every one of them that has a
 * sound goes into the atlas.
 */
export const ATLAS_PLAN = {
  /** Candidates read for each genre's radio, and for each Italian radio. */
  perStyle: 40,
  perItalianRadio: 150,
  /** The popularity percentiles the radios choose among: the better known half, and a little more. */
  popularity: { from: 40, to: 100 },
  /**
   * The artists whose best known songs enter the atlas: the singers, rappers and groups with a record label or a genre
   * that have the most Wikipedia articles, so many from Italy first, then so many others. Wikidata is asked for this many times
   * as many, since some are actors who sang, or have no genre on MusicBrainz.
   */
  artists: { italian: 1000, international: 2000, asked: 2 },
  /**
   * The songs with an article on Wikipedia: how many are kept for each of those artists, and among how many. Those of an
   * Italian artist mostly have one article, so more are looked at, and the releases they are on tell the hits; the others
   * need an article on at least five Wikipedias.
   */
  known: { kept: 12, italian: { articles: 1, looked: 60 }, international: { articles: 5, looked: 24 } },
  /**
   * An artist with fewer songs than this takes more from its most listened recordings, up to this many; so many of
   * those are looked at. ListenBrainz gives them only to who has a user token.
   */
  listened: { upTo: 7, looked: 21 },
  /** An artist's tag counts when people gave it at least this share of the times they gave its most given tag. */
  artistTagShare: 0.25,
} as const;
