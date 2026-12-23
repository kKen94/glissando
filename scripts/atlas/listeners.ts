/**
 * What public listeners of ListenBrainz play: for artists of every kind, some of the people who play each, and for each
 * of them the artists they play. ListenBrainz publishes both, CC0; no name is kept, not even in the cache.
 */
import { createHash } from 'node:crypto';

import { ATLAS_PLAN, LANGUAGE_LETTERS, LISTENBRAINZ_API_URL } from '@constants';

import { authorized, requiredToken } from './artists';
import type { AtlasFiles, Listener, ListenersFound } from './atlas-build.model';
import { getJson, readCache, say, writeCache } from './net';
import { failed } from './sources';

/** The time between two requests: with a token, ListenBrainz allows thirty every ten seconds. */
const GAP = 350;
const SAVED_EVERY = 25;

/**
 * The artists whose listeners are asked, by turns, the most listened first: five Italian ones, then one of each family,
 * every third of its own. So every kind of listener comes in from the start, wherever the asking stops.
 *
 * @param atlas The atlas.
 * @returns Their ids, each once.
 */
export const artistsToAsk = ({ index, pieces }: AtlasFiles): string[] => {
  const artists = pieces
    .flatMap(({ artists: own, songs }) =>
      own.a.map((place, at) => {
        const letters = songs.a.flatMap((by, song) => (by === at ? [songs.l.charAt(song)] : []));
        return {
          place,
          id: own.id[at] as string,
          family: index.genres[index.artists.g[place] as number]?.f[0] ?? '',
          italian: letters.filter(letter => LANGUAGE_LETTERS[letter] === 'it').length * 2 >= letters.length,
        };
      }),
    )
    .sort((a, b) => a.place - b.place);
  const italian = artists.filter(artist => artist.italian);
  const others = artists.filter(artist => !artist.italian);
  const queues = [...new Set(others.map(({ family }) => family))].map(family =>
    others.filter(artist => artist.family === family).filter((_, place) => place % 3 === 0),
  );
  const turns = Math.max(Math.ceil(italian.length / 5), ...queues.map(queue => queue.length));
  return Array.from({ length: turns }, (_, turn) => [
    ...italian.slice(turn * 5, turn * 5 + 5),
    ...queues.flatMap(queue => queue.slice(turn, turn + 1)),
  ]).flatMap(own => own.map(({ id }) => id));
};

/** The people who play an artist most, by name; none when ListenBrainz has not counted them. */
const listenersOf = async (artist: string, headers: Readonly<Record<string, string>>): Promise<string[]> => {
  const url = `${LISTENBRAINZ_API_URL}/stats/artist/${artist}/listeners`;
  const answer = await getJson<{ payload?: { listeners?: { user_name: string }[] } }>(url, GAP, undefined, headers);
  return (answer?.payload?.listeners ?? []).map(({ user_name: name }) => name);
};

/** The artists of the atlas a person plays, the most played first. */
const artistsOf = async (
  name: string,
  known: ReadonlySet<string>,
  headers: Readonly<Record<string, string>>,
): Promise<string[]> => {
  const { most, listens } = ATLAS_PLAN.listeners;
  const url = `${LISTENBRAINZ_API_URL}/stats/user/${encodeURIComponent(name)}/artists?range=all_time&count=1000`;
  const answer = await getJson<{
    payload?: { artists?: { artist_mbid?: string | null; listen_count: number }[] };
  }>(url, GAP, undefined, headers);
  return (answer?.payload?.artists ?? [])
    .filter(artist => artist.listen_count >= listens)
    .sort((a, b) => b.listen_count - a.listen_count)
    .flatMap(({ artist_mbid: id }) => (id && known.has(id) ? [id] : []))
    .slice(0, most);
};

/**
 * Finds the listeners, until there are enough. It can stop and start again: what it found stays in the cache.
 *
 * @param atlas The atlas whose artists count.
 * @returns The people found so far, by all the runs.
 * @throws {Error} When there is no token.
 */
export const fetchListeners = async (atlas: AtlasFiles): Promise<readonly Listener[]> => {
  const { wanted, each, skipped, least } = ATLAS_PLAN.listeners;
  const headers = authorized(requiredToken());
  const before = readCache<ListenersFound>('listeners.json', { asked: [], people: [] });
  const asked = new Set(before.asked);
  const people = [...before.people];
  const seen = new Set(people.map(({ u }) => u));
  const known = new Set(atlas.pieces.flatMap(({ artists }) => artists.id));
  const save = (): void => {
    writeCache('listeners.json', { asked: [...asked], people });
    say(`listeners: ${people.length} of ${wanted}, from ${asked.size} artists`);
  };
  for (const artist of artistsToAsk(atlas).filter(id => !asked.has(id))) {
    if (people.length >= wanted) {
      break;
    }
    try {
      const fresh = (await listenersOf(artist, headers))
        .slice(skipped)
        .map(name => ({ name, u: createHash('sha256').update(`glissando|${name}`).digest('hex').slice(0, 16) }))
        .filter(({ u }) => !seen.has(u))
        .slice(0, each);
      for (const { name, u } of fresh) {
        seen.add(u);
        const a = await artistsOf(name, known, headers);
        if (a.length >= least) {
          people.push({ u, a });
        }
      }
      asked.add(artist);
    } catch (error) {
      // The address of a person's listening names them: the message leaves it out.
      failed(`the listeners of ${artist}`, error instanceof Error ? error.name : error);
    }
    if (asked.size % SAVED_EVERY === 0) {
      save();
    }
  }
  save();
  return people;
};
