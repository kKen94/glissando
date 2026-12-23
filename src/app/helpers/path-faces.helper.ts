import { PATH } from '@constants';
import type { PathRequest, SharedFaces, ShownFaces, StopCandidate } from '@models';

/**
 * The faces of the end a stop is in, the first quarter of the list or the last one, when several were picked for it:
 * only then does each of them have a share of the songs there. A list of one song is all arrival.
 *
 * @param request The request.
 * @param stop The stop.
 * @returns The faces that share the end, or undefined in the middle of the list, or when one face alone was picked.
 */
export const sharedFaces = (request: PathRequest, stop: number): SharedFaces | undefined => {
  const stops = Math.ceil(request.size / 4);
  const levels = stop >= request.size - stops ? request.goal : stop < stops ? request.feel : undefined;
  return levels === undefined || levels.filter(level => level > 0).length < 2 ? undefined : { stops, levels };
};

/**
 * What one more song with the same face costs at an end where several faces were picked: nothing up to the share of the
 * face there, its level against the others' rounded up, then {@link PATH.crowd} for the first song beyond, twice as much
 * for the second, and so on. The order does not matter, so the moves between songs choose it.
 *
 * @param request The request.
 * @param list The other songs of the list.
 * @param stop The stop of the song.
 * @param face The face it shows.
 * @param place The place of the song it takes in the list, which does not count; none when it comes after them.
 * @returns The cost.
 */
export const crowding = (request: PathRequest, list: ShownFaces, stop: number, face: number, place = -1): number => {
  const shared = sharedFaces(request, stop);
  const level = shared?.levels[face] ?? 0;
  if (shared === undefined || level === 0) {
    return 0;
  }
  const share = Math.ceil((shared.stops * level) / shared.levels.reduce((sum, other) => sum + other, 0));
  const same = list.faces.filter(
    (other, index) =>
      other === face && index !== place && sharedFaces(request, list.stops[index] as number)?.levels === shared.levels,
  ).length;
  return PATH.crowd * Math.max(0, same + 1 - share);
};

/**
 * The cheapest songs, without putting all of them in order: thousands are asked about at every stop, and few are kept.
 *
 * @param songs The songs, in any order.
 * @param limit How many to keep.
 * @returns The songs kept, the cheapest first; of two that cost the same, the one that came first.
 */
export const cheapestOf = <T extends Pick<StopCandidate, 'cost'>>(songs: readonly T[], limit: number): T[] => {
  if (songs.length <= limit) {
    return [...songs].sort((a, b) => a.cost - b.cost);
  }
  const kept: T[] = [];
  for (const song of songs) {
    const dearest = kept.at(-1);
    if (kept.length < limit || (dearest !== undefined && song.cost < dearest.cost)) {
      const dearer = kept.findIndex(other => other.cost > song.cost);
      kept.splice(dearer === -1 ? kept.length : dearer, 0, song);
      kept.length = Math.min(kept.length, limit);
    }
  }
  return kept;
};

/**
 * The songs to try at an end where several faces were picked, by turns: the cheapest of each face, then the second
 * cheapest of each, and so on, so a face few songs have is not left out by one that many have. The faces nobody picked
 * take one turn together.
 *
 * @param songs The songs, in any order.
 * @param shared The faces that share the end.
 * @param limit How many to keep.
 * @returns The songs kept, the cheapest first.
 */
export const byTurns = <T extends Pick<StopCandidate, 'cost' | 'face'>>(
  songs: readonly T[],
  shared: SharedFaces,
  limit: number,
): T[] => {
  const faces = new Map<number, T[]>();
  for (const song of songs) {
    const face = shared.levels[song.face] === 0 ? -1 : song.face;
    const own = faces.get(face);
    if (own === undefined) {
      faces.set(face, [song]);
    } else {
      own.push(song);
    }
  }
  return [...faces.values()]
    .flatMap(own => cheapestOf(own, limit).map((song, turn) => ({ song, turn })))
    .sort((a, b) => a.turn - b.turn || a.song.cost - b.song.cost)
    .slice(0, limit)
    .map(({ song }) => song)
    .sort((a, b) => a.cost - b.cost);
};
