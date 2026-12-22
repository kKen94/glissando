import { PATH } from '@constants';
import type { AtlasSong, BeamState, PathRequest, PathStop, PathTarget, PoolSong, StopCandidate } from '@models';

import { shownFace } from './moods.helper';
import { fitsAt, identitiesOf, poolOf, stopCandidates, targetsOf, transition, unaryOf } from './path-cost.helper';
import { crowding } from './path-faces.helper';

/** One step of the beam: every list kept, followed by every song that fits; the cheapest {@link PATH.beam} kept. */
const expand = (
  request: PathRequest,
  pool: readonly PoolSong[],
  beam: readonly BeamState[],
  candidates: readonly StopCandidate[],
  stop: number,
  target: PathTarget,
  capped: boolean,
): BeamState[] => {
  const next: { state: BeamState; candidate: StopCandidate; cost: number }[] = [];
  for (const state of beam) {
    const last = pool[state.picks.at(-1) ?? -1];
    for (const candidate of candidates) {
      const entry = pool[candidate.index] as PoolSong;
      if (fitsAt(pool, state.picks, state.picks.length, candidate.index, request.size)) {
        const cost =
          state.cost +
          candidate.cost +
          transition(last, entry, target, capped) +
          crowding(request, state, stop, candidate.face);
        if (Number.isFinite(cost)) {
          next.push({ state, candidate, cost });
        }
      }
    }
  }
  return (
    next
      // Equal costs keep their order: the cheaper list before, then the cheaper song.
      .sort((a, b) => a.cost - b.cost)
      .slice(0, PATH.beam)
      .map(({ state, candidate, cost }) => ({
        picks: [...state.picks, candidate.index],
        stops: [...state.stops, stop],
        approximate: [...state.approximate, candidate.approximate],
        faces: [...state.faces, candidate.face],
        cost,
      }))
  );
};

/**
 * What a song costs at a place of a list: its own cost at the stop, and the moves from the song before and to the song
 * after.
 */
const localCost = (
  pool: readonly PoolSong[],
  picks: readonly number[],
  stops: readonly number[],
  targets: readonly PathTarget[],
  place: number,
  entry: PoolSong,
  own: number,
): number => {
  const after = pool[picks[place + 1] ?? -1];
  const nextTarget = targets[stops[place + 1] ?? -1];
  return (
    own +
    transition(pool[picks[place - 1] ?? -1], entry, targets[stops[place] as number] as PathTarget, false) +
    (after === undefined || nextTarget === undefined ? 0 : transition(entry, after, nextTarget, false))
  );
};

/** Swaps songs of the list for cheaper ones of their stop, place by place, until no swap helps. */
const repair = (
  request: PathRequest,
  pool: readonly PoolSong[],
  state: BeamState,
  candidates: readonly (readonly StopCandidate[])[],
  targets: readonly PathTarget[],
): { picks: number[]; approximate: boolean[] } => {
  const picks = [...state.picks];
  const approximate = [...state.approximate];
  const faces = [...state.faces];
  const costAt = (place: number, stop: number, option: StopCandidate): number =>
    localCost(pool, picks, state.stops, targets, place, pool[option.index] as PoolSong, option.cost) +
    crowding(request, { stops: state.stops, faces }, stop, option.face, place);
  for (let pass = 0; pass < PATH.repairPasses; pass += 1) {
    let improved = false;
    for (const [place, stop] of state.stops.entries()) {
      // Every song of the list came from the songs of its stop, and so does every swap.
      const options = candidates[stop] as readonly StopCandidate[];
      const current = options.find(option => option.index === picks[place]) as StopCandidate;
      let best = costAt(place, stop, current);
      let swap: StopCandidate | undefined;
      for (const option of options) {
        if (option.index !== picks[place] && fitsAt(pool, picks, place, option.index, request.size)) {
          const cost = costAt(place, stop, option);
          if (cost < best - 1e-9) {
            best = cost;
            swap = option;
          }
        }
      }
      if (swap !== undefined) {
        picks[place] = swap.index;
        approximate[place] = swap.approximate;
        faces[place] = swap.face;
        improved = true;
      }
    }
    if (!improved) {
      break;
    }
  }
  return { picks, approximate };
};

/**
 * Plans a playlist: at each stop, the songs near its mood; a beam search keeps the cheapest lists, where a list costs
 * its songs' distance from their stops, a little less for the person's taste, and the jumps of energy and mood between
 * songs; then a repair swaps a song when a cheaper one fits. A stop whose near songs are all taken gets the nearest song
 * left, while as many songs are left as stops; a stop no song can fill, or one left empty so that the few songs left go
 * to the stops they are near, is left out. A song with little of the faces of its stop is marked as approximate.
 *
 * @param request The moods, the size, the preferences and the seed.
 * @param songs The songs of the atlas and those found for this playlist.
 * @returns The songs in order, each with its stop; fewer than asked when there are not enough.
 */
export const planPath = (request: PathRequest, songs: readonly AtlasSong[]): PathStop[] => {
  const pool = poolOf(songs, request.preferences);
  if (pool.length === 0 || request.size < 1) {
    return [];
  }
  const targets = targetsOf(request, pool);
  const unary = unaryOf(request);
  const candidates = targets.map((target, stop) => stopCandidates(request, pool, target, stop, unary, PATH.candidates));
  let beam: BeamState[] = [{ picks: [], stops: [], approximate: [], faces: [], cost: 0 }];
  targets.forEach((target, stop) => {
    const tries = [
      () => expand(request, pool, beam, candidates[stop] as StopCandidate[], stop, target, true),
      () => expand(request, pool, beam, candidates[stop] as StopCandidate[], stop, target, false),
      () => {
        // The songs near this stop are all taken: the nearest songs left, however far, while as many songs are left
        // as stops; else the stop is left out, so the few songs left go to the stops after it that they are near.
        // Every list of the beam took as many songs, so each still has the nearest PATH.candidates songs it did not take.
        const taken = (beam[0] as BeamState).picks.length;
        if (pool.length - taken < request.size - stop) {
          return [];
        }
        candidates[stop] = stopCandidates(request, pool, target, stop, unary, PATH.candidates + taken, true, taken);
        return expand(request, pool, beam, candidates[stop], stop, target, false);
      },
    ];
    for (const attempt of tries) {
      const next = attempt();
      if (next.length > 0) {
        beam = next;
        return;
      }
    }
  });
  const best = beam[0] as BeamState;
  const { picks, approximate } = repair(request, pool, best, candidates, targets);
  return picks.map((index, place) => ({
    song: (pool[index] as PoolSong).song,
    approximate: approximate[place] === true,
    stop: best.stops[place] as number,
  }));
};

/**
 * Another song for one place of a playlist, when the person changes it: the cheapest song of the stop of that place
 * that fits the list, counting the moves from the song before and to the song after; when every song near the stop is
 * taken, the cheapest one left.
 *
 * @param request The moods, the size, the preferences and the seed.
 * @param songs The songs of the atlas and those found for this playlist.
 * @param list The playlist now, each song with its stop: none of its songs is taken again, in any version.
 * @param place The place.
 * @returns The new song, or undefined when none is left.
 */
export const replacementFor = (
  request: PathRequest,
  songs: readonly AtlasSong[],
  list: readonly PathStop[],
  place: number,
): PathStop | undefined => {
  const pool = poolOf(songs, request.preferences);
  const targets = targetsOf(request, pool);
  // A list planned for more songs than are asked now keeps to the last stop.
  const stops = list.map(planned => Math.min(planned.stop, targets.length - 1));
  const stop = stops[place];
  const target = stop === undefined ? undefined : targets[stop];
  if (stop === undefined || target === undefined) {
    return undefined;
  }
  const taken = new Set(list.flatMap(planned => identitiesOf(planned.song)));
  const picks = list.map(planned => {
    const own = identitiesOf(planned.song);
    return pool.findIndex(entry => entry.identities.some(name => own.includes(name)));
  });
  const faces = list.map((planned, index) =>
    shownFace(planned.song.moods, (targets[stops[index] as number] as PathTarget).levels),
  );
  const unary = unaryOf(request);
  for (const every of [false, true]) {
    let best: PathStop | undefined;
    let bestCost = Number.POSITIVE_INFINITY;
    for (const option of stopCandidates(
      request,
      pool,
      target,
      stop,
      unary,
      pool.length,
      every,
      every ? list.length : 0,
    )) {
      const entry = pool[option.index] as PoolSong;
      if (!entry.identities.some(name => taken.has(name)) && fitsAt(pool, picks, place, option.index, request.size)) {
        const changed = picks.map((pick, other) => (other === place ? option.index : pick));
        const cost =
          localCost(pool, changed, stops, targets, place, entry, option.cost) +
          crowding(request, { stops, faces }, stop, option.face, place);
        if (cost < bestCost) {
          best = { song: entry.song, approximate: option.approximate, stop };
          bestCost = cost;
        }
      }
    }
    if (best !== undefined) {
      return best;
    }
  }
  return undefined;
};
