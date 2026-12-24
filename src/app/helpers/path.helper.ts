import { PATH } from '@constants';
import type {
  AtlasSong,
  BeamState,
  PathRequest,
  PathStop,
  PathTarget,
  PoolSong,
  StopCandidate,
  StopPick,
} from '@models';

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
): StopPick[] => {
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
  return picks.map((index, place) => ({
    index,
    approximate: approximate[place] as boolean,
    face: faces[place] as number,
    stop: state.stops[place] as number,
  }));
};

/**
 * The cheapest of some songs for one place of a list, among those that fit it, counting the moves from the song before
 * and to the song after.
 */
const cheapestAt = (
  request: PathRequest,
  pool: readonly PoolSong[],
  list: readonly StopPick[],
  place: number,
  options: readonly StopCandidate[],
): StopCandidate | undefined => {
  const picks = list.map(({ index }) => index);
  const stops = list.map(({ stop }) => stop);
  const faces = list.map(({ face }) => face);
  const targets = targetsOf(request, pool, stops);
  let best: StopCandidate | undefined;
  let bestCost = Number.POSITIVE_INFINITY;
  for (const option of options) {
    if (fitsAt(pool, picks, place, option.index, request.size)) {
      const cost =
        localCost(pool, picks, stops, targets, place, pool[option.index] as PoolSong, option.cost) +
        crowding(request, { stops, faces }, stops[place] as number, option.face, place);
      if (cost < bestCost) {
        best = option;
        bestCost = cost;
      }
    }
  }
  return best;
};

/**
 * The stops a list of so many songs goes to: all of them when there is a song for each; else as many as the songs, at
 * even distances from the first to the last, or the last alone.
 */
const stopsFor = (songs: number, size: number): number[] =>
  Array.from({ length: songs }, (_, turn) => (songs === 1 ? size - 1 : Math.round((turn * (size - 1)) / (songs - 1))));

/**
 * Plans a list of so many songs at most, one for each of the stops they go to: see {@link stopsFor}. At each stop, the
 * songs near its mood; when those are all taken, the nearest ones left, however far, if the list goes to every stop. A
 * stop none of them can take is left out.
 */
const planOver = (
  request: PathRequest,
  pool: readonly PoolSong[],
  near: readonly (readonly StopCandidate[])[],
  songs: number,
): StopPick[] => {
  const kept = stopsFor(songs, request.size);
  const targets = targetsOf(request, pool, kept);
  const candidates = [...near];
  let beam: BeamState[] = [{ picks: [], stops: [], approximate: [], faces: [], cost: 0 }];
  kept.forEach(stop => {
    const target = targets[stop] as PathTarget;
    const take = (options: readonly StopCandidate[], capped = false): BeamState[] => {
      candidates[stop] = options;
      return expand(request, pool, beam, options, stop, target, capped);
    };
    // Every list of the beam took as many songs, so each still has the nearest PATH.candidates songs it did not take.
    const taken = (beam[0] as BeamState).picks.length;
    const tries = [
      () => take(near[stop] as readonly StopCandidate[], true),
      () => take(near[stop] as readonly StopCandidate[]),
      () =>
        songs < request.size
          ? []
          : take(stopCandidates(request, pool, target, stop, unaryOf(request), PATH.candidates + taken, true, taken)),
    ];
    for (const attempt of tries) {
      const next = attempt();
      if (next.length > 0) {
        beam = next;
        return;
      }
    }
  });
  return repair(request, pool, beam[0] as BeamState, candidates, targets);
};

/**
 * Fills the stops a list skips, the farthest from its songs first, each with the cheapest song that suits it and can
 * still come. The songs near a stop can be all by artists the list has already, or by those the person plays past their
 * share, with many others a little farther.
 */
const fill = (
  request: PathRequest,
  pool: readonly PoolSong[],
  targets: readonly PathTarget[],
  list: readonly StopPick[],
): readonly StopPick[] => {
  const away = (stop: number): number => Math.min(...list.map(other => Math.abs(other.stop - stop)));
  const skipped = [...targets.keys()].filter(stop => away(stop) > 0).sort((a, b) => away(b) - away(a));
  for (const stop of skipped) {
    const opened = [...list, { index: -1, approximate: false, face: -1, stop }].sort((a, b) => a.stop - b.stop);
    const place = opened.findIndex(other => other.stop === stop);
    const target = targets[stop] as PathTarget;
    // As if every song that leads with a face picked for an end were taken: any song that fits the end will do.
    const options = stopCandidates(request, pool, target, stop, unaryOf(request), pool.length, true, pool.length);
    const suited = options.filter(option => !option.approximate);
    const best = cheapestAt(request, pool, opened, place, suited);
    if (best !== undefined) {
      const filled = opened.map(other => (other.stop === stop ? { ...best, stop } : other));
      return fill(request, pool, targets, filled);
    }
  }
  return list;
};

/**
 * Plans a playlist: at each stop, the songs near its mood; a beam search keeps the cheapest lists, where a list costs
 * its songs' distance from their stops, a little less for the person's taste, and the jumps of energy and mood between
 * songs; then a repair swaps a song when a cheaper one fits. A song with little of the faces of its stop is marked as
 * approximate. When the songs end before the way does, they go along the whole of it, on fewer stops, so that the list
 * comes to the mood wanted. A stop still empty takes any song that suits it: a playlist is shorter than asked only when
 * none is left, as when the others are all by artists it has already.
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
  const near = targets.map((target, stop) => stopCandidates(request, pool, target, stop, unary, PATH.candidates));
  let list = planOver(request, pool, near, request.size);
  // The last stops all have the mood wanted: a list has arrived at the first of them. Each turn has fewer songs than the
  // one before, or comes to the very last stop.
  while (list.length > 0 && (list.at(-1) as StopPick).stop < request.size - PATH.endStay) {
    list = planOver(request, pool, near, list.length);
  }
  return fill(request, pool, targets, list).map(({ index, approximate, stop }) => ({
    song: (pool[index] as PoolSong).song,
    approximate,
    stop,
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
  const picked = list.map((planned, at): StopPick => {
    const own = identitiesOf(planned.song);
    const its = stops[at] as number;
    return {
      index: pool.findIndex(entry => entry.identities.some(name => own.includes(name))),
      approximate: planned.approximate,
      face: shownFace(planned.song.moods, (targets[its] as PathTarget).levels),
      stop: its,
    };
  });
  const unary = unaryOf(request);
  for (const every of [false, true]) {
    const left = stopCandidates(request, pool, target, stop, unary, pool.length, every, every ? list.length : 0).filter(
      ({ index }) => !(pool[index] as PoolSong).identities.some(name => taken.has(name)),
    );
    const best = cheapestAt(request, pool, picked, place, left);
    if (best !== undefined) {
      return { song: (pool[best.index] as PoolSong).song, approximate: best.approximate, stop };
    }
  }
  return undefined;
};
