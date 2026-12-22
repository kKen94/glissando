/**
 * How the path is planned: a beam search, which keeps the best few partial playlists at each stop instead of only the
 * best one, over the songs whose mood is near each stop. The values come from the research on the planner, with the
 * corrections of its review: a straight glide, small preferences, and at most a fifth of songs the person knows.
 * First values, to be tuned on real playlists: the first one, from down and tension to peace and power, ended on love
 * songs, so the faces of a family now count less and a song leads with a face its stop has.
 */
export const PATH = {
  /**
   * How much the other faces of a family count toward a face: sadness and down are near, sadness and joy are not. A
   * quarter, so that a love song does not pass for a calm one: at a half, tenderness 2 counted as peace 1.
   */
  kappa: 0.25,
  /**
   * How much a song costs for each level its strongest face, one its stop has not, is above the strongest face of the
   * stop it has: see `foreignLead`.
   */
  foreign: 0.3,
  /** The least level of a face at a stop for the face to be one of the stop's. */
  faceFloor: 0.25,
  /** The fewest songs a stop needs before a rule gives way: the gate, then the faces picked for an end. */
  fewest: 3,
  /** The farthest a song's mood may be from its stop, and the farthest when too few songs are that near. */
  gate: 0.75,
  gateRelaxed: 0.94,
  /**
   * How much an unsure mood counts as distance: a song whose levels nobody checked is never a perfect match. A mood from
   * the sound alone adds at most 0.06, no more than taste can take off, so the mood comes first and a surer song wins
   * only among songs about as near.
   */
  doubt: 0.1,
  /** The songs kept for each stop, and the partial playlists kept at each step. */
  candidates: 60,
  beam: 64,
  repairPasses: 2,
  /** How much the person's taste lowers the cost of a song, from 0 to 1 of taste. */
  taste: 0.12,
  /** How much a song the person knows lowers it, at the two ends of the path and elsewhere. */
  knownAtEnds: 0.05,
  known: 0.025,
  /** A little chance, so the same moods do not always give the same list. */
  jitter: 0.02,
  /** How much a song of the last lists raises it, the most recent list first. */
  recent: [0.06, 0.03, 0.03],
  /** Energy may jump at most this much from a song to the next, or one and a half times the step of the path. */
  energyCap: 0.25,
  energyWeight: 4,
  /**
   * The mood may jump at most this much from a song to the next, or twice the step of the path: from a full face to a
   * full face of another family, as from sadness 3 to joy 3 (1.40 apart), is refused; within a family, as from peace 3
   * to tenderness 3 (1.01), is not.
   */
  moodCap: 1.35,
  moodWeight: 1,
  moodSlack: 0.25,
  /** An artist comes back after at least this many songs. */
  artistGap: 3,
  /** The share of songs the person already knows. */
  knownShare: 0.2,
  /** The songs that stay at the arrival before the list ends. */
  endStay: 2,
} as const;

/** The families of the faces, in the order of MOODS: a face is near the others of its family. */
export const FACE_FAMILIES = [
  'sad',
  'sad',
  'calm',
  'calm',
  'calm',
  'calm',
  'vital',
  'vital',
  'vital',
  'tense',
] as const;

/** Whether each face is pleasant (1) or unpleasant (-1), in the order of MOODS. */
export const VALENCE_SIGNS = [-1, -1, 1, 1, 1, 1, 1, 1, 1, -1] as const;

/** The unpleasant faces, by their place in MOODS: down, sadness and tension. */
export const UNPLEASANT_FACES: readonly number[] = [0, 1, 9];

/**
 * A song whose words are clearly down or sad never takes a stop that is calm or joyful without sadness, however well
 * its sound and the person's taste fit: a rule, not a cost. Its words reach `level` on one of `faces`, down and sadness
 * by their place in MOODS, read with a confidence of `confidence` or more, from 0 to 2. The stop is pleasant, and its
 * down and sadness stay under `stopSadness`, the least a person can pick. "Gli anni" by 883 sounds cheerful, and its
 * words are sad.
 */
export const SAD_WORDS = { faces: [0, 1], level: 2, confidence: 1, stopSadness: 1 } as const;

/** How excited each face is, from -1 calm to 1 excited, in the order of MOODS. */
export const AROUSAL = [-0.7, -0.4, -0.3, -0.4, -0.7, -0.2, 0.4, 0.6, 0.8, 0.7] as const;

/** The energy a mood has, before the songs say better: `base + slope × arousal`. */
export const ENERGY_OF_AROUSAL = { base: 0.5, slope: 0.5 } as const;

/** Below this many songs of the person's genres, the playlist takes songs of every genre too. */
export const POOL_MIN = 120;

/** A typed artist matches from three characters on, so a single letter does not match everyone. */
export const MIN_ARTIST_TEXT = 3;

/**
 * How much a song suits the person's taste, from 0 to 1: a song by an artist they typed, liked before, or by an
 * artist near one of those; else a base, raised a little by a genre or a decade they picked.
 */
export const TASTE = {
  typed: 1,
  liked: 1,
  nearTyped: 0.9,
  listened: 0.85,
  nearListened: 0.75,
  base: 0.5,
  style: 0.1,
  decade: 0.1,
} as const;
