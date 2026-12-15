/**
 * How the script that builds the atlas finds its songs: the radio of each genre and each Italian radio give their most
 * popular songs first, and every one of them that has a sound goes into the atlas.
 */
export const ATLAS_PLAN = {
  /** Candidates read for each genre's radio, and for each Italian radio. */
  perStyle: 40,
  perItalianRadio: 150,
  /** The popularity percentiles the radios choose among: the better known half, and a little more. */
  popularity: { from: 40, to: 100 },
} as const;
