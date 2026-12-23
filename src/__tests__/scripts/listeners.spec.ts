import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ATLAS_PLAN, LISTENBRAINZ_API_URL } from '@constants';

import type { AtlasFiles, ListenersFound } from '../../../scripts/atlas/atlas-build.model';
import { artistsToAsk, fetchListeners } from '../../../scripts/atlas/listeners';
import { FIRST_PIECE, INDEX } from '../_atlas-file';

/** The network and the cache of the script, in memory. */
const net = vi.hoisted(() => {
  const files = new Map<string, unknown>();
  return {
    files,
    CACHE: '/cache',
    getJson:
      vi.fn<
        (url: string, gapMs: number, timeoutMs?: number, headers?: Readonly<Record<string, string>>) => Promise<unknown>
      >(),
    listenBrainzToken: vi.fn<() => string | null>(),
    readCache: <T>(name: string, fallback: T): T =>
      files.has(name) ? (structuredClone(files.get(name)) as T) : fallback,
    writeCache: (name: string, value: unknown): void => {
      files.set(name, structuredClone(value));
    },
    writeText: vi.fn(),
    say: vi.fn(),
  };
});

vi.mock('../../../scripts/atlas/net', () => net);

/** An atlas of artists with a song each: of rock, in the language each letter says. */
const atlasOf = (languages: string, genres = languages.replace(/./g, '1')): AtlasFiles => {
  const places = [...languages].map((_, place) => place);
  return {
    index: {
      ...INDEX,
      artists: { n: places.map(place => `Artist ${place}`), g: [...genres].map(Number), p: places.map(() => 0) },
    },
    pieces: [
      {
        artists: { a: places, id: places.map(place => `mbid-${place}`), near: places.map(() => []) },
        songs: { ...FIRST_PIECE.songs, t: places.map(place => `Song ${place}`), a: places, l: languages },
      },
    ],
  };
};

/**
 * Someone who plays so many artists of the atlas, the last ones most, and one more hardly ever; and one the atlas does
 * not have, and one with no id.
 */
const plays = (count: number): object => ({
  payload: {
    artists: [
      { artist_mbid: `mbid-${count}`, listen_count: 4 },
      { artist_mbid: null, listen_count: 900 },
      { artist_mbid: 'elsewhere', listen_count: 800 },
      ...Array.from({ length: count }, (_, place) => ({ artist_mbid: `mbid-${place}`, listen_count: 5 + place })),
    ],
  },
});

const found = (): ListenersFound => net.files.get('listeners.json') as ListenersFound;

describe('Given the artists whose listeners are asked', () => {
  it('Then five Italian ones come by turns with one of each family, every third of its own', () => {
    // Two of pop in English among those of rock, and seven in Italian.
    const atlas = atlasOf('eeeeeeeiiiiiii', '11101100000000');

    expect(artistsToAsk(atlas).map(id => Number(id.slice(5)))).toEqual([7, 8, 9, 10, 11, 0, 3, 12, 13, 4]);
  });
});

describe('Given what public listeners play', () => {
  const { least, listens, skipped, wanted } = ATLAS_PLAN.listeners;

  beforeEach(() => {
    net.files.clear();
    net.getJson.mockReset();
    net.listenBrainzToken.mockReturnValue('token');
  });

  it('Then some people of each artist are kept with the artists they play, and never their names', async () => {
    expect.assertions(6);

    const atlas = atlasOf('e'.repeat(least + 2));
    const names = ['most faithful', 'second', 'Anna B', 'few', 'Carl', 'late'];
    net.getJson.mockImplementation(url =>
      Promise.resolve(
        url.endsWith('/listeners')
          ? { payload: { listeners: url.includes('/mbid-0/') ? names.map(name => ({ user_name: name })) : [] } }
          : plays(url.includes('/few/') ? least - 1 : least + 1),
      ),
    );
    const people = await fetchListeners(atlas);

    expect(skipped).toBe(2);
    expect(people).toHaveLength(2);
    // The most played first, and none played fewer times than it takes.
    expect(people[0]?.a).toEqual(Array.from({ length: least + 1 }, (_, place) => `mbid-${least - place}`));
    expect(listens).toBe(5);
    expect(net.getJson.mock.calls[1]).toEqual([
      `${LISTENBRAINZ_API_URL}/stats/user/Anna%20B/artists?range=all_time&count=1000`,
      350,
      undefined,
      { Authorization: 'Token token' },
    ]);
    expect(names.some(name => JSON.stringify(found()).includes(name))).toBe(false);
  });

  it('Then nobody and no artist is asked twice, also when it starts again, and it stops when there are enough', async () => {
    expect.assertions(4);

    const atlas = atlasOf('e'.repeat(least + 1));
    net.getJson.mockImplementation(url =>
      Promise.resolve(
        url.endsWith('/listeners')
          ? { payload: { listeners: ['a', 'b', 'same person'].map(name => ({ user_name: name })) } }
          : plays(least + 1),
      ),
    );
    await fetchListeners(atlas);
    const asked = net.getJson.mock.calls.length;
    expect(found().people).toHaveLength(1);
    await fetchListeners(atlas);
    expect(net.getJson).toHaveBeenCalledTimes(asked);

    net.files.set('listeners.json', { asked: [], people: Array.from({ length: wanted }, () => ({ u: '', a: [] })) });
    await fetchListeners(atlas);
    expect(net.getJson).toHaveBeenCalledTimes(asked);
    net.listenBrainzToken.mockReturnValue(null);
    await expect(fetchListeners(atlas)).rejects.toThrow('token');
  });

  it('Then an artist whose answer fails is asked again next time, and no message names a person', async () => {
    expect.assertions(3);

    const atlas = atlasOf('e'.repeat(least + 1));
    net.getJson.mockImplementation(url =>
      url.endsWith('/mbid-0/listeners')
        ? Promise.resolve({ payload: { listeners: ['a', 'b', 'Anna'].map(name => ({ user_name: name })) } })
        : url.endsWith('/listeners')
          ? Promise.resolve(null)
          : Promise.reject(new Error(`502 for ${url}`)),
    );
    await fetchListeners(atlas);

    expect(found().asked).not.toContain('mbid-0');
    expect(found().asked).toContain('mbid-3');
    expect(JSON.stringify(net.say.mock.calls)).not.toContain('Anna');
  });
});
