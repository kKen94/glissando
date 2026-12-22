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
 * The songs to try at a stop, by turns at an end where several faces were picked: the cheapest of each face, then the
 * second cheapest of each, and so on, so a face few songs have is not left out by one that many have. The faces nobody
 * picked take one turn together.
 *
 * @param candidates The songs, the cheapest first.
 * @param shared The faces that share the end, if any.
 * @param limit How many to keep.
 * @returns The songs kept, the cheapest first.
 */
export const byTurns = (
  candidates: readonly StopCandidate[],
  shared: SharedFaces | undefined,
  limit: number,
): StopCandidate[] => {
  if (shared === undefined) {
    return candidates.slice(0, limit);
  }
  const taken = new Map<number, number>();
  return (
    candidates
      .map(candidate => {
        const face = shared.levels[candidate.face] === 0 ? -1 : candidate.face;
        const turn = taken.get(face) ?? 0;
        taken.set(face, turn + 1);
        return { candidate, turn };
      })
      // Within a turn the order stays: the cheapest first.
      .sort((a, b) => a.turn - b.turn)
      .slice(0, limit)
      .map(({ candidate }) => candidate)
      .sort((a, b) => a.cost - b.cost)
  );
};
