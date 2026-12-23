import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ATLAS_PLAN, GENRE_FAMILIES, MUSICBRAINZ_API_URL } from '@constants';

import {
  fetchComposerIds,
  fetchLatinNames,
  fetchSongwriterIds,
  fetchTagged,
} from '../../../scripts/atlas/artist-details';
import type { SeedArtist } from '../../../scripts/atlas/atlas-build.model';
import { isLatin, namesOfStyle } from '../../../scripts/atlas/pick-artists';

/** The network and the cache of the script, in memory: each test gives the answers, and reads the files written. */
const net = vi.hoisted(() => {
  const files = new Map<string, unknown>();
  return {
    files,
    CACHE: '/cache',
    getJson: vi.fn<(url: string, gapMs: number) => Promise<unknown>>(),
    readCache: <T>(name: string, fallback: T): T =>
      files.has(name) ? (structuredClone(files.get(name)) as T) : fallback,
    writeCache: (name: string, value: unknown): void => {
      files.set(name, structuredClone(value));
    },
    say: vi.fn(),
  };
});

vi.mock('../../../scripts/atlas/net', () => net);

/** The searches of artists asked so far: what each looks for, and from which place. */
const searches = (): [string, number][] =>
  net.getJson.mock.calls
    .map(([url]) => new URL(url).searchParams)
    .map(params => [params.get('query') ?? '', Number(params.get('offset'))]);

/** The search for the artists of salsa, under any of its names. */
const SALSA = `tag:(${namesOfStyle('genres.style.salsa')
  .map(name => `"${name}"`)
  .join(' OR ')})`;

/** Enough artists of every genre but salsa. */
const artists: SeedArtist[] = GENRE_FAMILIES.flatMap(({ id, styles }) =>
  Array.from({ length: ATLAS_PLAN.artists.genre.artists }, (_, place) => ({
    mbid: `${id}-${place}`,
    name: `${id} ${place}`,
    italian: false,
    families: [id],
    styles: styles.map(style => style.slice('genres.style.'.length)).filter(style => style !== 'salsa'),
    listens: 9000,
    rare: false,
  })),
);

/** An artist as MusicBrainz's search gives it, with the tag of salsa. */
const row = (id: string): object => ({ id, name: `Name ${id}`, tags: [{ name: 'salsa', count: 2 }] });
const page = (from: number, count = 100): object[] =>
  Array.from({ length: count }, (_, place) => row(`${from + place}`));

beforeEach(() => {
  net.files.clear();
  net.getJson.mockReset();
  net.say.mockReset();
});

describe('Given the exact genres with few artists', () => {
  it('Then MusicBrainz is asked who has a tag of theirs, page by page, no more than once a second, and each run keeps it', async () => {
    expect.assertions(5);
    net.getJson
      .mockResolvedValueOnce({ count: 101, artists: page(0) })
      .mockResolvedValueOnce({ count: 101, artists: [{ id: 'last', name: 'Last', area: { name: 'Cuba' } }] });

    const tagged = await fetchTagged(artists);

    expect(Object.keys(tagged)).toEqual(['salsa']);
    expect(Object.keys(tagged['salsa'] ?? {})).toHaveLength(101);
    expect([tagged['salsa']?.['0'], tagged['salsa']?.['last']]).toEqual([
      { name: 'Name 0', area: null, tags: [{ tag: 'salsa', count: 2 }] },
      { name: 'Last', area: 'Cuba', tags: [] },
    ]);
    expect(net.getJson.mock.calls.every(([url, gap]) => url.startsWith(MUSICBRAINZ_API_URL) && gap >= 1000)).toBe(true);

    await fetchTagged(artists);

    expect(searches()).toEqual([
      [SALSA, 0],
      [SALSA, 100],
    ]);
  });

  it('Then a genre with more artists than a search gives is asked by the years they were born or formed in', async () => {
    expect.assertions(3);
    net.getJson.mockImplementation(url => {
      const params = new URL(url).searchParams;
      const isWhole = !(params.get('query') ?? '').includes('begin:');
      return Promise.resolve(
        isWhole ? { count: 900, artists: page(Number(params.get('offset'))) } : { count: 1, artists: [row('Celia')] },
      );
    });

    const tagged = await fetchTagged(artists);

    const periods = searches().filter(([query]) => query.includes('begin:'));

    expect(searches()).toHaveLength(5 + 6);
    expect(periods.filter(([query]) => query.startsWith(`${SALSA} AND begin:[`))).toHaveLength(6);
    expect(Object.keys(tagged['salsa'] ?? {})).toHaveLength(501);
  });

  it('Then a search that fails, or answers no list, is asked again on the next run', async () => {
    expect.assertions(3);
    net.getJson.mockRejectedValueOnce(new Error('503 for the search'));

    expect(await fetchTagged(artists)).toEqual({});

    net.getJson.mockResolvedValueOnce({ error: 'busy' });

    expect(await fetchTagged(artists)).toEqual({});

    net.getJson.mockResolvedValueOnce({ artists: [] });

    expect(await fetchTagged(artists)).toEqual({ salsa: {} });
  });
});

describe('Given what Wikidata says of the artists', () => {
  it('Then the Italian ones who write their songs come from their occupation, asked once', async () => {
    expect.assertions(3);
    net.getJson.mockResolvedValue({ results: { bindings: [{ mbid: { value: 'de-andre' } }] } });

    expect(await fetchSongwriterIds()).toEqual(['de-andre']);
    expect(await fetchSongwriterIds()).toEqual(['de-andre']);
    expect(searches().map(([query]) => query.includes('wd:Q488205') && query.includes('wd:Q38'))).toEqual([true]);
  });

  it('Then who makes music mostly for TV series comes from the works, series against films', async () => {
    expect.assertions(2);
    net.getJson.mockResolvedValue({ results: { bindings: [{ mbid: { value: 'djawadi' } }] } });

    expect(await fetchComposerIds()).toEqual(['djawadi']);
    expect(searches().map(([query]) => query.includes('wd:Q5398426') && query.includes('wd:Q11424'))).toEqual([true]);
  });

  it('Then no answer means none', async () => {
    expect.assertions(1);
    net.getJson.mockResolvedValue(null);

    expect(await fetchSongwriterIds()).toEqual([]);
  });
});

describe('Given artists whose name is in another script', () => {
  const hisaishi = { mbid: 'joe', name: '久石譲' };
  const kino = { mbid: 'kino', name: 'Кино' };

  it('Then a name with a Latin letter, or with none at all, stays as it is', () => {
    expect(['Björk', '883', 'BTS (방탄소년단)', '久石譲', 'Кино'].map(isLatin)).toEqual([
      true,
      true,
      true,
      false,
      false,
    ]);
  });

  it('Then they get the one MusicBrainz sorts them by, with the surname last, asked once', async () => {
    expect.assertions(2);
    net.getJson.mockResolvedValue({
      artists: [
        { id: 'joe', name: '久石譲', 'sort-name': 'Hisaishi, Joe' },
        { id: 'kino', name: 'Кино', 'sort-name': 'Kino' },
      ],
    });
    await fetchLatinNames([hisaishi, kino, { mbid: 'queen', name: 'Queen' }]);

    expect(await fetchLatinNames([hisaishi, kino])).toEqual({ joe: 'Joe Hisaishi', kino: 'Kino' });
    expect(searches()).toEqual([['arid:(joe OR kino)', 0]]);
  });

  it('Then with no answer they keep their own, and are asked again on the next run', async () => {
    expect.assertions(3);
    net.getJson.mockRejectedValueOnce(new Error('503 for the search')).mockResolvedValueOnce(null);

    expect(await fetchLatinNames([kino])).toEqual({});
    expect(await fetchLatinNames([kino])).toEqual({});

    net.getJson.mockResolvedValueOnce({ artists: [{ id: 'kino', name: 'Кино' }] });

    expect(await fetchLatinNames([kino])).toEqual({ kino: 'Кино' });
  });
});
