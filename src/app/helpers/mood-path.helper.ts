import { AROUSAL, ASKED, ENERGY_OF_AROUSAL, FACE_FAMILIES, MOODS, PATH, UNPLEASANT_FACES } from '@constants';
import type { MoodLevels } from '@models';

/**
 * The levels of a mood where the other faces of a family lend a face some weight, so that sadness is nearer to down than
 * to joy: each face gains {@link PATH.kappa} of the others of its family.
 *
 * @param levels The ten levels.
 * @returns The smoothed levels.
 */
export const smoothLevels = (levels: MoodLevels): number[] =>
  levels.map(
    (level, face) =>
      level +
      PATH.kappa *
        levels.reduce(
          (sum, other, index) => (index !== face && FACE_FAMILIES[index] === FACE_FAMILIES[face] ? sum + other : sum),
          0,
        ),
  );

/**
 * How far a song is from the mood of a stop: the root of the mean squared difference of their faces, where a face the
 * stop has not counts {@link PATH.extra}. A face is the stop's from {@link PATH.faceFloor}. At a stop of sadness 2, a
 * song with sadness 2 and nostalgia 2 is 0.45 away, one with nostalgia 2 alone 0.77.
 *
 * @param song The song's levels.
 * @param stop The levels of the stop, possibly between two whole levels.
 * @returns The distance.
 */
export const stopDistance = (song: MoodLevels, stop: readonly number[]): number => {
  // A plain loop: a plan asks this of every song at every stop. Both have a level for each face, so the place of one is
  // the place of the other.
  let sum = 0;
  for (let face = 0; face < MOODS.length; face += 1) {
    const wanted = stop[face] as number;
    sum += (wanted >= PATH.faceFloor ? 1 : PATH.extra) * ((song[face] as number) - wanted) ** 2;
  }
  return Math.sqrt(sum / MOODS.length);
};

/**
 * How far two smoothed moods are, for the move from a song to the next: the root of the mean squared difference of their
 * faces. Peace 2 and peace 3 are 0.34 apart, joy 3 and peace 3 are 1.44.
 *
 * @param a Smoothed levels.
 * @param b Smoothed levels.
 * @returns The distance.
 */
export const moodDistance = (a: readonly number[], b: readonly number[]): number => {
  // Both have a level for each face, so the place of one is the place of the other.
  const sum = a.reduce((total, level, face) => total + (level - (b[face] as number)) ** 2, 0);
  return Math.sqrt(sum / MOODS.length);
};

const weighted = (levels: MoodLevels, weights: readonly number[]): number => {
  const total = levels.reduce((all, level) => all + level, 0);
  const sum = levels.reduce((all, level, face) => all + level * (weights[face] as number), 0);
  return total === 0 ? 0 : sum / total;
};

/**
 * Whether a song's strongest face is one of the faces of a mood; a tie counts. A love song with some power, tenderness
 * 2.5 and power 1.5, does not lead with a face of peace and power.
 *
 * @param song The song's levels.
 * @param levels The levels of the mood, such as the arrival a person picked.
 * @returns True when a face of the mood is as strong in the song as its strongest face.
 */
export const leadsWith = (song: MoodLevels, levels: readonly number[]): boolean => {
  const least = Math.max(...song) - PATH.tie;
  return levels.some((level, face) => level > 0 && (song[face] as number) >= least);
};

/**
 * How far a song leads with a face its stop has not: how much its strongest such face is above the strongest face of the
 * stop it has. A face is the stop's from {@link PATH.faceFloor}. At a stop of peace and power, the love song with
 * tenderness 2.5 and power 1.5 leads by 1.
 *
 * @param song The song's levels.
 * @param stop The levels of the stop, possibly between two whole levels.
 * @returns The lead; 0 when the song's strongest face is one of the stop's.
 */
export const foreignLead = (song: MoodLevels, stop: readonly number[]): number => {
  let own = 0;
  let foreign = 0;
  // Both have a level for each face, so the place of one is the place of the other.
  song.forEach((level, face) => {
    if ((stop[face] as number) >= PATH.faceFloor) {
      own = Math.max(own, level);
    } else {
      foreign = Math.max(foreign, level);
    }
  });
  return Math.max(0, foreign - own);
};

/**
 * Whether a song misses what its stop is about, so the page says it is only the nearest one left: none of the faces of
 * the stop is in the song half as strong as the strongest of the stop, or another face leads the song by a whole level.
 * At an arrival of peace 3 and power 3, a song with power 3 alone does not miss it, and a song with joy 2 does.
 *
 * @param song The song's levels.
 * @param stop The levels of the stop, possibly between two whole levels.
 * @returns True when it does.
 */
export const missesStop = (song: MoodLevels, stop: readonly number[]): boolean => {
  const own = Math.max(0, ...song.filter((_, face) => (stop[face] as number) >= PATH.faceFloor));
  return own < Math.max(...stop) / 2 || foreignLead(song, stop) >= 1;
};

/**
 * How far the strongest pleasant face of a mood is above its strongest unpleasant one. The weaker faces do not count:
 * almost every song has a little nostalgia and a little joy, and adding them up a song of sadness 2.7 and nostalgia 2
 * would come out pleasant.
 */
const pleasantLead = (levels: MoodLevels): number => {
  let pleasant = 0;
  let unpleasant = 0;
  levels.forEach((level, face) => {
    if (UNPLEASANT_FACES.includes(face)) {
      unpleasant = Math.max(unpleasant, level);
    } else {
      pleasant = Math.max(pleasant, level);
    }
  });
  return pleasant - unpleasant;
};

/**
 * How pleasant a mood is, from -1 to 1: how far its strongest pleasant face is above its strongest unpleasant one, as a
 * share of its strongest face.
 *
 * @param levels The ten levels.
 * @returns The valence; 0 for no mood.
 */
export const valenceOf = (levels: MoodLevels): number => {
  const top = Math.max(...levels);
  return top === 0 ? 0 : pleasantLead(levels) / top;
};

/**
 * How excited a mood is, from -1 to 1: the levels weighted by the arousal of each face.
 *
 * @param levels The ten levels.
 * @returns The arousal; 0 for no mood.
 */
export const arousalOf = (levels: MoodLevels): number => weighted(levels, AROUSAL);

/**
 * Whether a mood leans to sad or tense faces: then the playlist leaves it after one song instead of two.
 *
 * @param levels The ten levels.
 * @returns True when the sad and tense faces weigh more than the calm and vital ones.
 */
export const isHeavy = (levels: MoodLevels): boolean => {
  const sums = { sad: 0, calm: 0, vital: 0, tense: 0 };
  levels.forEach((level, face) => (sums[FACE_FAMILIES[face] as keyof typeof sums] += level));
  return Math.max(sums.sad, sums.tense) > Math.max(sums.calm, sums.vital);
};

/**
 * Whether a song fits a stop near one end of the path: near an end that is clearly pleasant, no song with an unpleasant
 * face stronger than the others, nor at 2 or more; near an end that is clearly unpleasant, no song whose pleasant faces
 * are all stronger than its unpleasant ones.
 *
 * @param song The song's levels.
 * @param end The levels of that end.
 * @returns True when the song fits.
 */
export const fitsEnd = (song: MoodLevels, end: MoodLevels): boolean => {
  const wanted = valenceOf(end);
  if (Math.abs(wanted) < 0.3) {
    return true;
  }
  const lead = pleasantLead(song);
  return wanted < 0 ? lead <= PATH.tie : lead >= 0 && UNPLEASANT_FACES.every(face => (song[face] as number) < 2);
};

/**
 * The songs that stay at the start before the glide: one after a heavy start, two otherwise, none for short lists.
 *
 * @param feel The levels of the start.
 * @param size The number of songs.
 * @returns How many.
 */
export const startStay = (feel: MoodLevels, size: number): number =>
  Math.min(isHeavy(feel) ? 1 : 2, Math.max(0, Math.floor((size - 2) / 2)));

/**
 * The levels to look for in a song when a person picks a mood: its strongest face goes to {@link ASKED}, and the others
 * keep their share of it. "A little" joy is 1.7, a joyful song but not the most joyful, and tension 3 with down 1 is
 * tension 2.3 with down 0.8.
 *
 * @param levels The levels the person picked, whole numbers from 0 to 3.
 * @returns The levels to look for.
 */
export const askedLevels = (levels: MoodLevels): number[] => {
  const top = Math.max(...levels);
  return levels.map(level => (top === 0 ? 0 : (level * (ASKED.start + ASKED.step * top)) / top));
};

/**
 * The mood of each stop: the start for one song, or two when the start is not heavy; a straight glide; the arrival for
 * the last {@link PATH.endStay} songs. Three songs or fewer glide from the first to the last. Start and arrival are the
 * ones the person picked, as levels to look for in a song: see {@link askedLevels}.
 *
 * @param feel The levels of the start.
 * @param goal The levels of the arrival.
 * @param size The number of songs.
 * @returns The levels of each stop.
 */
export const pathStops = (feel: MoodLevels, goal: MoodLevels, size: number): number[][] => {
  const first = startStay(feel, size);
  const last = Math.min(PATH.endStay, Math.max(0, Math.floor((size - 2) / 2)));
  const from = askedLevels(feel);
  const to = askedLevels(goal);
  return Array.from({ length: size }, (_, stop) => {
    let share: number;
    if (size <= 3) {
      share = size === 1 ? 1 : stop / (size - 1);
    } else if (stop < first) {
      share = 0;
    } else if (stop >= size - last) {
      share = 1;
    } else {
      share = (stop - first + 1) / (size - first - last + 1);
    }
    return from.map((level, face) => level + ((to[face] as number) - level) * share);
  });
};

/**
 * The mood of a song's stop.
 *
 * @param stops The levels of each stop: see {@link pathStops}.
 * @param stop The stop the song was planned for: while a list made for more songs is planned again, it may be past the
 *   last one.
 * @returns The levels of the stop, or of the last one.
 */
export const stopLevels = (stops: readonly (readonly number[])[], stop: number): readonly number[] =>
  stops[Math.min(stop, stops.length - 1)] as readonly number[];

/**
 * How energy follows arousal among these songs: the straight line that fits them best, or the default one when they
 * cannot tell.
 *
 * @param points Each song's arousal and energy.
 * @returns The base and the slope.
 */
export const energyFit = (
  points: readonly (readonly [arousal: number, energy: number])[],
): { base: number; slope: number } => {
  const n = points.length;
  const meanA = points.reduce((sum, [a]) => sum + a, 0) / Math.max(1, n);
  const meanE = points.reduce((sum, [, e]) => sum + e, 0) / Math.max(1, n);
  const spread = points.reduce((sum, [a]) => sum + (a - meanA) ** 2, 0);
  if (spread < 1e-6) {
    return ENERGY_OF_AROUSAL;
  }
  const slope = points.reduce((sum, [a, e]) => sum + (a - meanA) * (e - meanE), 0) / spread;
  return { base: meanE - slope * meanA, slope };
};

/**
 * A generator of numbers from 0 to 1 that gives the same numbers for the same seed (mulberry32).
 *
 * @param seed Any number.
 * @returns The generator.
 */
export const seededRandom = (seed: number): (() => number) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
};

/**
 * The luck of a song in a playlist, from 0 to 1: it depends on the seed and on the song alone, so it is the same at every
 * stop, and a new size or a song changed leaves the luck of the others as it was.
 *
 * @param seed The seed of the playlist.
 * @param key The key of the song.
 * @returns The luck.
 */
export const luckOf = (seed: number, key: string): number => {
  // FNV-1a, a short hash of a text, started from the seed.
  let hash = seed ^ 0x811c9dc5;
  for (let at = 0; at < key.length; at += 1) {
    hash = Math.imul(hash ^ key.charCodeAt(at), 0x01000193);
  }
  return seededRandom(hash)();
};
