import {
  CLOSENESS,
  HEARD_UNKNOWN,
  MIN_ARTIST_TEXT,
  PATH,
  POOL_MIN,
  SAD_SONGS,
  STYLE_KEY_PREFIX,
  TASTE,
} from '@constants';
import type {
  AtlasSong,
  GenreChoice,
  MoodLevels,
  PathPreferences,
  PathRequest,
  PathTarget,
  PoolSong,
  StopCandidate,
} from '@models';

import { comparableName, songKey } from './atlas.helper';
import { comparableTitle, trackPair } from './listening.helper';
import {
  arousalOf,
  energyFit,
  fitsEnd,
  foreignLead,
  leadsWith,
  luckOf,
  missesStop,
  moodDistance,
  pathStops,
  smoothLevels,
  startStay,
  stopDistance,
  valenceOf,
} from './mood-path.helper';
import { shownFace } from './moods.helper';
import { byTurns, cheapestOf, sharedFaces } from './path-faces.helper';

/**
 * What a song costs for the genres picked: nothing in one of them, when none is picked, or when its genre is not known,
 * as for one found through a typed artist; {@link TASTE.sideFamily} in a family picked whole that is not the main one
 * of its artist; {@link TASTE.otherStyle} in the family of a genre picked, but in another genre of it or in none we
 * know; {@link TASTE.otherFamily} elsewhere.
 */
const genreCost = (song: AtlasSong, genres: GenreChoice): number => {
  if (Object.keys(genres).length === 0 || song.families.length === 0) {
    return 0;
  }
  const costs = song.families.map((family, rank) => {
    const choice = genres[family];
    if (choice === undefined) {
      return TASTE.otherFamily;
    }
    if (choice === 'all') {
      return rank === 0 ? 0 : TASTE.sideFamily;
    }
    return choice.some(style => song.styles.includes(style.slice(STYLE_KEY_PREFIX.length))) ? 0 : TASTE.otherStyle;
  });
  return Math.min(...costs);
};

/** Whether a song is by an artist the person typed. */
const isTyped = (artist: string, typed: readonly string[]): boolean =>
  typed.some(name => {
    const wanted = comparableName(name);
    return wanted.length >= MIN_ARTIST_TEXT && artist.includes(wanted);
  });

/**
 * How much what the person prefers makes a song dearer, or cheaper when below 0, see {@link TASTE}, and how much the
 * doubt on its mood counts, see {@link PATH.doubt}. The genres picked say nothing about an artist asked for by name.
 */
const tasteOf = (
  song: AtlasSong,
  artist: string,
  liked: boolean,
  preferences: PathPreferences,
): { taste: number; doubt: number } => {
  const unsure = 1 - song.confidence;
  const other =
    preferences.decades.size === 0 || (song.decade !== null && preferences.decades.has(song.decade))
      ? 0
      : TASTE.otherDecade;
  const typed = isTyped(artist, preferences.artists);
  const found = song.origin === 'live' ? TASTE.found : 0;
  const heard = TASTE.heard * (song.heard - HEARD_UNKNOWN);
  const cost = (typed ? 0 : genreCost(song, preferences.genres)) + other + found + heard;
  if (liked || typed) {
    return { taste: cost + (typed ? TASTE.typed : TASTE.liked), doubt: PATH.doubt.asked * unsure };
  }
  const close = preferences.close.get(song.artistId) ?? 0;
  const near = Math.min(TASTE.close * close, preferences.nearTyped.has(artist) ? TASTE.nearTyped : 0);
  const asked = close >= CLOSENESS.piece || near === TASTE.nearTyped || song.origin === 'live';
  return { taste: cost + near, doubt: (asked ? PATH.doubt.near : PATH.doubt.other) * unsure };
};

/** The title of a song as its other versions have it; as it is written, for one that is all signs. */
const titleKey = (title: string): string => comparableTitle(title) || title;

/**
 * The names a song goes by, which another version of it shares: its code, and its comparable title with the
 * MusicBrainz id of its first artist and with its credit. "Vampires" and "Vampires - 2011 Remaster" by one artist
 * share one, and so do "Here Comes The Sun" and "Here Comes the Sun (Radio Edit)", as the atlas counts them.
 *
 * @param song The song.
 * @param title Its comparable title, when it is known already.
 * @returns Its names.
 */
export const identitiesOf = (
  song: Pick<AtlasSong, 'title' | 'artist' | 'artistId' | 'isrc'>,
  title = titleKey(song.title),
): string[] => [
  ...(song.isrc === '' ? [] : [song.isrc]),
  ...(song.artistId === '' ? [] : [`${title}|id:${song.artistId}`]),
  `${title}|${comparableName(song.artist) || song.artist}`,
];

/**
 * The songs a playlist may take, with what the planner needs of each: one version of each song, the first one, by its
 * code or by its title and artist; never a song changed before, in any version, nor one in a language not picked; the
 * families of the genres picked and the artists typed, unless fewer than {@link POOL_MIN} songs are left. A like or a
 * recent playlist counts for every version.
 *
 * @param songs The songs of the atlas and those found for this playlist, the atlas first.
 * @param preferences What the person prefers.
 * @returns The pool.
 */
export const poolOf = (songs: readonly AtlasSong[], preferences: PathPreferences): PoolSong[] => {
  // The three lists follow the songs, so the place of a song is the place of its key, its title and its names.
  const keys = songs.map(songKey);
  const titles = songs.map(song => titleKey(song.title));
  const identities = songs.map((song, index) => identitiesOf(song, titles[index]));
  // A mark on one version of a song marks every version: a change, a like, a place in a recent playlist.
  const marked = (wanted: ReadonlySet<string>): Set<string> =>
    new Set(identities.flatMap((own, index) => (wanted.has(keys[index] as string) ? own : [])));
  const avoided = marked(preferences.avoided);
  const liked = marked(preferences.liked);
  const recent = preferences.recent.map(list => marked(new Set(list)));
  const seen = new Set<string>();
  const allowed = songs.flatMap((song, index) => {
    const own = identities[index] as string[];
    const duplicate = own.some(name => seen.has(name));
    own.forEach(name => seen.add(name));
    return !duplicate &&
      !own.some(name => avoided.has(name)) &&
      (preferences.lyrics.size === 0 || (song.lyrics !== null && preferences.lyrics.has(song.lyrics)))
      ? [{ song, key: keys[index] as string, title: titles[index] as string, own, artist: comparableName(song.artist) }]
      : [];
  });
  const picked = allowed.filter(
    ({ song, artist }) =>
      genreCost(song, preferences.genres) < TASTE.otherFamily || isTyped(artist, preferences.artists),
  );
  const hasAtlas = songs.some(song => song.origin === 'atlas');
  return (picked.length >= POOL_MIN ? picked : allowed).map(({ song, key, title, own, artist }) => {
    const age = recent.findIndex(list => own.some(name => list.has(name)));
    const typed = isTyped(artist, preferences.artists);
    return {
      song,
      key,
      artist,
      title,
      identities: own,
      smooth: smoothLevels(song.moods),
      ...tasteOf(
        song,
        artist,
        own.some(name => liked.has(name)),
        preferences,
      ),
      known: preferences.listenedSongs.has(trackPair(song.title, song.artist)),
      played: preferences.listenedArtists.has(artist) && !typed,
      found: hasAtlas && song.origin === 'live' && !typed,
      age: age === -1 ? undefined : age,
    };
  });
};

/** Whether a stop is calm or joyful without sadness: pleasant, its down and sadness under {@link SAD_SONGS}. */
const isSadFree = (levels: MoodLevels): boolean =>
  valenceOf(levels) > 0 && SAD_SONGS.faces.every(face => (levels[face] as number) < SAD_SONGS.stopSadness);

/**
 * The stops of a request, with their energy from the songs of the pool.
 *
 * @param request The request.
 * @param pool The pool.
 * @param kept The stops the list goes to, in order, when it skips some: the change at each is from the one before it.
 * @returns Every stop of the request.
 */
export const targetsOf = (request: PathRequest, pool: readonly PoolSong[], kept?: readonly number[]): PathTarget[] => {
  const fit = energyFit(pool.map(entry => [arousalOf(entry.song.moods), entry.song.energy] as const));
  const energy = (levels: readonly number[]): number =>
    Math.min(1, Math.max(0, fit.base + fit.slope * arousalOf(levels)));
  const stops = pathStops(request.feel, request.goal, request.size);
  return stops.map((levels, index) => {
    const before = stops[kept === undefined ? index - 1 : (kept.filter(stop => stop < index).at(-1) ?? -1)];
    return {
      levels,
      energy: energy(levels),
      step:
        before === undefined
          ? undefined
          : {
              energy: energy(levels) - energy(before),
              mood: moodDistance(smoothLevels(levels), smoothLevels(before)),
            },
      sadFree: isSadFree(levels),
    };
  });
};

/** What a song costs at a stop: its distance in mood, made larger by the doubt on its mood. */
export const moodCost = (entry: PoolSong, target: PathTarget): number =>
  Math.hypot(stopDistance(entry.song.moods, target.levels), entry.doubt);

/**
 * Builds the function that tells a song's own cost at a stop: its mood, more when it leads with a face the stop has not
 * or misses the stop, what the person prefers, where it was heard last, and a little chance.
 */
export const unaryOf = (
  request: PathRequest,
): ((entry: PoolSong, target: PathTarget, stop: number, mood?: number) => number) => {
  const first = startStay(request.feel, request.size);
  return (entry, target, stop, mood = moodCost(entry, target)) => {
    const atEnds = stop < first || stop >= request.size - PATH.endStay;
    return (
      mood +
      PATH.foreign * foreignLead(entry.song.moods, target.levels) +
      (missesStop(entry.song.moods, target.levels) ? PATH.misses : 0) +
      entry.taste -
      (entry.known ? (atEnds ? PATH.knownAtEnds : PATH.known) : 0) +
      (entry.age === undefined ? 0 : (PATH.recent[entry.age] ?? 0)) +
      PATH.luck * luckOf(request.seed, entry.key)
    );
  };
};

/**
 * The songs worth trying at one stop: those within the gate of its mood and fitting the guarded ends, the cheapest
 * first. At the start and in the last quarter, only songs that lead with a face picked for that end, while at least
 * {@link PATH.fewest} do that no list has taken: no love song at an arrival of peace and power. An end where several
 * faces were picked has the wider gate, as a song with one of them is far from the others, and tries them by turns. When
 * too few songs are within the gate, the wider gate, then every song; and every song when asked, for a stop whose near
 * songs are all taken. A song that misses the stop is marked as approximate: see {@link missesStop}. A song listeners
 * feel as sad is never one of a calm or joyful stop, not even the last one left: see {@link SAD_SONGS}.
 *
 * @param request The request.
 * @param pool The pool.
 * @param target The stop.
 * @param stop Its place.
 * @param unary The cost of a song at a stop, from {@link unaryOf}.
 * @param limit How many to keep.
 * @param every Whether to keep every song that fits the stop, however far, and not only the nearest ones.
 * @param taken How many songs each list has taken, any of which may lead with a face picked for an end.
 * @returns The candidates.
 */
export const stopCandidates = (
  request: PathRequest,
  pool: readonly PoolSong[],
  target: PathTarget,
  stop: number,
  unary: ReturnType<typeof unaryOf>,
  limit: number,
  every = false,
  taken = 0,
): StopCandidate[] => {
  const atStart = stop < startStay(request.feel, request.size);
  const atEnd = stop >= request.size - Math.ceil(request.size / 4);
  const shared = sharedFaces(request, stop);
  const moodsOf = (index: number): MoodLevels => (pool[index] as PoolSong).song.moods;
  const open = [...pool.keys()].filter(index => !target.sadFree || !(pool[index] as PoolSong).song.sad);
  const guarded = open.filter(
    index => (!atStart || fitsEnd(moodsOf(index), request.feel)) && (!atEnd || fitsEnd(moodsOf(index), request.goal)),
  );
  const led = guarded.filter(
    index =>
      (!atStart || leadsWith(moodsOf(index), request.feel)) && (!atEnd || leadsWith(moodsOf(index), request.goal)),
  );
  const fitting = led.length >= PATH.fewest + taken ? led : guarded;
  const scored = (fitting.length > 0 ? fitting : open).map(index => ({
    index,
    mood: moodCost(pool[index] as PoolSong, target),
  }));
  let chosen = scored;
  if (!every) {
    const within = (gate: number): typeof scored => scored.filter(({ mood }) => mood <= gate);
    const near = within(shared === undefined ? PATH.gate : PATH.gateRelaxed);
    const wider = near.length >= PATH.fewest ? near : within(PATH.gateRelaxed);
    chosen = wider.length >= PATH.fewest ? wider : scored;
  }
  const priced = chosen.map(({ index, mood }) => ({
    index,
    cost: unary(pool[index] as PoolSong, target, stop, mood),
    face: shared === undefined ? 0 : shownFace(moodsOf(index), target.levels),
  }));
  return (shared === undefined ? cheapestOf(priced, limit) : byTurns(priced, shared, limit)).map(({ index, cost }) => ({
    index,
    cost,
    approximate: missesStop(moodsOf(index), target.levels),
    face: shownFace(moodsOf(index), target.levels),
  }));
};

/** What going from one song to the next costs: an energy or a mood that jumps more than the path does. */
export const transition = (from: PoolSong | undefined, to: PoolSong, target: PathTarget, capped: boolean): number => {
  if (from === undefined || target.step === undefined) {
    return 0;
  }
  const jump = to.song.energy - from.song.energy;
  const moodJump = moodDistance(from.smooth, to.smooth);
  const step = target.step;
  if (
    capped &&
    (Math.abs(jump) > Math.max(PATH.energyCap, 1.5 * Math.abs(step.energy)) ||
      moodJump > Math.max(PATH.moodCap, 2 * step.mood))
  ) {
    return Number.POSITIVE_INFINITY;
  }
  return (
    PATH.energyWeight * (jump - step.energy) ** 2 +
    PATH.moodWeight * Math.max(0, moodJump - step.mood - PATH.moodSlack) ** 2
  );
};

/**
 * Whether two songs are by one artist: the same MusicBrainz id of the first artist credited, or the same credit.
 * "Toby Love" and "Toby Love feat. Del Blokke" are one artist.
 */
const sameArtistAs = (a: PoolSong, b: PoolSong): boolean =>
  (a.song.artistId !== '' && a.song.artistId === b.song.artistId) || a.artist === b.artist;

/**
 * Whether a song may take a place in a list: never twice, nor in a list that has another song with its title, such as a
 * cover; its artist, under any credit, not within {@link PATH.artistGap} places nor more than once every ten songs; and
 * few songs the person knows, or by artists they play, or found live.
 *
 * @param pool The pool.
 * @param picks The list, as places in the pool; -1 for a place left empty.
 * @param place The place to fill; the list's length to add a song at the end.
 * @param index The song, as its place in the pool.
 * @param size The length the list will have.
 * @returns True when it fits.
 */
export const fitsAt = (
  pool: readonly PoolSong[],
  picks: readonly number[],
  place: number,
  index: number,
  size: number,
): boolean => {
  const entry = pool[index];
  if (entry === undefined) {
    return false;
  }
  let artist = 0;
  let known = 0;
  let played = 0;
  let found = 0;
  for (const [other, pick] of picks.entries()) {
    const song = pool[pick];
    if (other === place || song === undefined) {
      continue;
    }
    if (
      pick === index ||
      song.title === entry.title ||
      (entry.song.isrc !== '' && song.song.isrc === entry.song.isrc)
    ) {
      return false;
    }
    if (sameArtistAs(song, entry)) {
      if (Math.abs(other - place) <= PATH.artistGap) {
        return false;
      }
      artist += 1;
    }
    known += Number(song.known);
    played += Number(song.played);
    found += Number(song.found);
  }
  return (
    artist < Math.ceil(size / 10) &&
    (!entry.known || known < Math.floor(PATH.knownShare * size)) &&
    (!entry.played || played < Math.floor(PATH.playedShare * size)) &&
    (!entry.found || found < Math.floor(PATH.foundShare * size))
  );
};
