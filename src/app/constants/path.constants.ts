/**
 * How the path is planned: a beam search, which keeps the best few partial playlists at each stop instead of only the
 * best one, over the songs whose mood is near each stop: a straight glide, the choices of the person, and at most a
 * fifth of songs they know. Tuned in December 2026 on the ways between every two faces, in twelve genres, by how strongly
 * listeners feel with each song the faces of its stop: a list from down and tension to peace and power had ended on love
 * songs.
 */
export const PATH = {
  /**
   * How much a face the stop has not counts in the distance of a song from it, against 1 for a face it has: a person
   * says what they feel, not what they do not, and almost every song has a little of many faces. With a half, the songs
   * nearest to sadness were those with a little of it and nothing else; with a tenth they are the sad ones, and the lists
   * take one different song more in ten.
   */
  extra: 0.1,
  /**
   * How much the other faces of a family count toward a face from a song to the next: going from sadness to down is a
   * smaller move than going from sadness to joy.
   */
  kappa: 0.25,
  /**
   * How much a song costs for each level its strongest face, one its stop has not, is above the strongest face of the
   * stop it has: see `foreignLead`.
   */
  foreign: 0.3,
  /**
   * How much a song costs at a stop whose mood it misses, see `missesStop`: less than one of another genre or decade than
   * those picked, but enough for a near song of another to come before a far one of the picked. So the genres with few
   * songs, as bachata has none that is tense, keep to the way: without this, one song in twelve of a list of bachata was
   * far from its stop.
   */
  misses: 0.3,
  /**
   * Two faces of a song nearer than this are as strong as each other: it shows the one its stop is about, and leads with
   * both. The readers tell apart levels a third from each other, and the sound moves a face by less than this 97 times
   * in 100.
   */
  tie: 0.2,
  /** The least level of a face at a stop for the face to be one of the stop's. */
  faceFloor: 0.25,
  /** The fewest songs a stop needs before a rule gives way: the gate, then the faces picked for an end. */
  fewest: 3,
  /** The farthest a song's mood may be from its stop, and the farthest when too few songs are that near. */
  gate: 0.75,
  gateRelaxed: 0.94,
  /**
   * How much an unsure mood counts as distance: a song nobody estimated is never a perfect match, and it is taken where
   * the others are far. A mood from the sound alone counts as 0.33, as far as it is from what listeners feel, on the
   * 3,519 songs of the atlas; one estimated by a reader who knew only the artist or the style, as 0.11. A song the person
   * asked for, by an artist they typed or with their like, has no doubt, and one by an artist they play or near theirs,
   * or found live, a third of it.
   */
  doubt: { asked: 0, near: 0.2, other: 0.55 },
  /** The songs kept for each stop, and the partial playlists kept at each step. */
  candidates: 60,
  beam: 64,
  repairPasses: 2,
  /** How much a song the person knows lowers it, at the two ends of the path and elsewhere. */
  knownAtEnds: 0.05,
  known: 0.025,
  /**
   * How much a song of the last lists costs, the most recent list first, and the most that luck costs a song: so the
   * same moods, picked again, give other songs. In six lists in a row, no song was also in the list before, and less than
   * one in twenty in any of those before; as many suit their place. With luck alone, as in a browser that keeps nothing,
   * six in twenty come from the list before.
   */
  recent: [0.25, 0.225, 0.2, 0.175, 0.15, 0.125, 0.1, 0.075, 0.05, 0.025],
  luck: 0.16,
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
  /** The largest share of songs the person already knows, and of songs found live, whose mood is less sure. */
  knownShare: 0.2,
  foundShare: 0.2,
  /** The largest share of songs by artists the person plays: the others are by artists near them, who are new to them. */
  playedShare: 0.35,
  /** The songs that stay at the arrival before the list ends. */
  endStay: 2,
  /**
   * How much each song costs at an end where several faces were picked, beyond the share of its face there: of five
   * songs at an arrival of peace and power, three show one face and two the other, and not all five the same. At 1 the
   * shares hold however many times the same playlist is made; at a half, one time in four a face lost a place.
   */
  crowd: 1,
} as const;

/**
 * What a level a person picks looks for in a song, for the strongest face picked: `start + step × level`, so 1.7, 2 and
 * 2.3 for a little, a lot and very much. Looking for 1, the nearest songs are those where every mood is faint: from a
 * little of a face to a little of another, 75% of the well-known ones suited their place; looking for 1.7, 89%.
 */
export const ASKED = { start: 1.4, step: 0.3 } as const;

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

/** The unpleasant faces, by their place in MOODS: down, sadness and tension. */
export const UNPLEASANT_FACES: readonly number[] = [0, 1, 9];

/**
 * A song listeners feel as sad never takes a stop that is calm or joyful without sadness, however well the person's
 * taste fits: a rule, not a cost. They feel `level` or more of one of `faces`, down and sadness by their place in MOODS,
 * and no less than any of the faces `against`: a slow piece of peace 2 and sadness 1.7 calms more than it saddens. The
 * stop is pleasant, and its down and sadness stay under `stopSadness`, just under the least a person can pick: a little
 * sadness next to a lot of joy looks for 0.77, see {@link ASKED}.
 */
export const SAD_SONGS = { faces: [0, 1], against: [2, 3, 4, 5, 6, 7, 8], level: 4 / 3, stopSadness: 0.75 } as const;

/** How excited each face is, from -1 calm to 1 excited, in the order of MOODS. */
export const AROUSAL = [-0.7, -0.4, -0.3, -0.4, -0.7, -0.2, 0.4, 0.6, 0.8, 0.7] as const;

/** The energy a mood has, before the songs say better: `base + slope × arousal`. */
export const ENERGY_OF_AROUSAL = { base: 0.5, slope: 0.5 } as const;

/** Below this many songs of the person's genres, the playlist takes songs of every genre too. */
export const POOL_MIN = 120;

/** A typed artist matches from three characters on, so a single letter does not match everyone. */
export const MIN_ARTIST_TEXT = 3;

/**
 * What the person prefers, on the scale of the distance in mood: a song is dearer above 0, cheaper below.
 *
 * A song of another decade, or of another genre of a family, has to be much nearer to its stop to be taken. With an era
 * picked, 99% of a list is of it, and with an exact genre 96%, on the 80 genres with enough songs. With a family picked
 * whole, an artist whose main one is another is dearer by {@link TASTE.sideFamily}, even with an exact genre of it:
 * Hans Zimmer has contemporary music, and three songs in ten of a classical list were from films. Read without knowing
 * how they were chosen, 92% of the songs are of the family, against 74% when an exact genre of it was enough.
 *
 * An artist typed takes about the two songs in twenty an artist may have. The closer an artist is to those a person plays
 * or typed, the cheaper, by {@link TASTE.close} at most: on 420 lists for people who play a lot, 48% of the songs were by
 * artists they play that the page was not told of, against 22% without it. With half of it they are three fewer in a
 * hundred; with twice, one more, but a list has one artist fewer.
 *
 * A song found live is cheaper because it is new: its mood, from the sound alone, is always farther from a stop than the
 * best songs of the atlas, so without that none would come in. With it two songs in twenty do when a few are found, three
 * when many are; for seven in ten of them the face from the sound is one listeners feel. A song many people listen to is
 * cheaper too: by mood alone, a list of a library of tens of thousands is mostly of songs few have heard.
 */
export const TASTE = {
  typed: -0.3,
  nearTyped: -0.15,
  liked: -0.15,
  close: -0.5,
  found: -0.15,
  heard: -0.15,
  sideFamily: 0.3,
  otherStyle: 0.5,
  otherFamily: 0.6,
  otherDecade: 0.5,
} as const;
