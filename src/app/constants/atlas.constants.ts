/**
 * How the script that builds the atlas finds its songs: the radio of each genre and each Italian radio give their most
 * popular songs first, the radio of each famous artist gives its best known songs, and every one of them that has a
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
  /** The best known songs kept for each of those artists, and how many of its most listened recordings are looked at. */
  perArtist: 7,
  lookedPerArtist: 21,
  /**
   * The popularity windows of each artist's radio, as percentiles of its own recordings: the top 1% holds the hits of
   * an artist with thousands of recordings, the top 10% those of a smaller one. A radio gives 50 recordings at most.
   */
  artistWindows: [
    { from: 99, to: 100 },
    { from: 90, to: 100 },
  ],
  /** An artist's tag counts when people gave it at least this share of the times they gave its most given tag. */
  artistTagShare: 0.25,
} as const;
