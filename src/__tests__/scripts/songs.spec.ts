import { beforeEach, describe, expect, it, vi } from 'vitest';

import { WIKIDATA_SPARQL_URL } from '@constants';

import type {
  KnownSong,
  MusicBrainzRecording,
  SeedArtist,
  SongRecording,
  WikidataAnswer,
} from '../../../scripts/atlas/atlas-build.model';
import { bestKnown, recordingsOfSongs, songsOfAnswer } from '../../../scripts/atlas/pick';
import { fetchKnownSongs } from '../../../scripts/atlas/songs';

/** The network and the cache of the script, in memory: each test gives the answers. */
const net = vi.hoisted(() => {
  const files = new Map<string, unknown>();
  return {
    files,
    getJson: vi.fn<(url: string) => Promise<unknown>>(),
    readCache: <T>(name: string, fallback: T): T =>
      files.has(name) ? (structuredClone(files.get(name)) as T) : fallback,
    writeCache: (name: string, value: unknown): void => {
      files.set(name, structuredClone(value));
    },
    say: vi.fn(),
  };
});

vi.mock('../../../scripts/atlas/net', () => net);

/** A row of Wikidata: a song of an artist, with its titles, its articles and its year. */
const row = (
  mbid: string,
  id: string,
  titles: readonly string[],
  articles: number,
  year?: number,
): NonNullable<NonNullable<WikidataAnswer['results']>['bindings']>[number] => ({
  mbid: { value: mbid },
  song: { value: `http://www.wikidata.org/entity/${id}` },
  titles: { value: titles.join('\t') },
  n: { value: String(articles) },
  ...(year === undefined ? {} : { year: { value: String(year) } }),
});

const song = (id: string, title: string, articles = 1, year: number | null = null): KnownSong => ({
  id,
  titles: [title],
  articles,
  year,
});

/** A recording of MusicBrainz with this title, on so many releases. */
const recording = (
  id: string,
  title: string,
  releases: number,
  change: Partial<MusicBrainzRecording> = {},
): MusicBrainzRecording => ({ id, title, length: 240_000, releases: Array.from({ length: releases }), ...change });

beforeEach(() => {
  net.files.clear();
  net.getJson.mockReset();
  net.say.mockReset();
});

describe('Given the songs with an article Wikidata finds', () => {
  it('Then each artist asked has its own, those with the most articles first, or none', () => {
    const songs = songsOfAnswer(['a-883', 'a-queen', 'a-none'], {
      results: {
        bindings: [
          row('a-883', 'Q1', ['Gli anni'], 2, 1995),
          row('a-queen', 'Q2', ['Bohemian Rhapsody', 'Rapsodia bohemia'], 64, 1975),
          row('a-883', 'Q3', ['Come mai'], 3),
          row('a-other', 'Q4', ['Not asked'], 9),
        ],
      },
    });

    expect(songs).toEqual({
      'a-883': [
        { id: 'Q3', titles: ['Come mai'], articles: 3, year: null },
        { id: 'Q1', titles: ['Gli anni'], articles: 2, year: 1995 },
      ],
      'a-queen': [{ id: 'Q2', titles: ['Bohemian Rhapsody', 'Rapsodia bohemia'], articles: 64, year: 1975 }],
      'a-none': [],
    });
  });

  it('Then a single named by its two sides has the title of each, and other versions and odd rows are no songs', () => {
    const songs = songsOfAnswer(['a'], {
      results: {
        bindings: [
          row('a', 'Q1', ['Albachiara/Fegato, fegato spappolato', 'albachiara / Fegato, fegato spappolato'], 3),
          row('a', 'Q2', ['6/1/sfigato'], 1),
          row('a', 'Q3', ['Albachiara (live)'], 1),
          row('a', 'Q4', [''], 1),
          { mbid: { value: 'a' }, titles: { value: 'No item' } },
          { song: { value: 'http://www.wikidata.org/entity/Q5' } },
        ],
      },
    });

    expect(songs['a']?.map(({ titles }) => titles)).toEqual([
      ['Albachiara/Fegato, fegato spappolato', 'Albachiara', 'Fegato, fegato spappolato'],
      ['6/1/sfigato'],
    ]);
  });

  it.each([null, {}, { results: {} }])('Then an answer with no list, such as %j, is an error, not no songs', answer => {
    expect(() => songsOfAnswer(['a'], answer)).toThrow('no list of songs');
  });
});

describe('Given the recordings MusicBrainz finds for those songs', () => {
  it('Then a song takes the one on the most releases, with the codes, the releases and the first year of them all', () => {
    const [found] = recordingsOfSongs(
      [song('Q1', 'Gli anni')],
      [
        recording('r1', 'Gli anni', 3, { isrcs: ['IT1'], 'first-release-date': '1995-06-01' }),
        recording('r2', 'Gli Anni', 20, {
          isrcs: ['IT2', 'IT1'],
          'first-release-date': '2004',
          'artist-credit': [
            { name: '883', joinphrase: ' & ', artist: { id: 'a-883' } },
            { name: 'Nek', joinphrase: '', artist: { id: 'a-nek' } },
          ],
        }),
        recording('r3', 'Gli anni (remix)', 90, { isrcs: ['IT3'], 'first-release-date': '1990' }),
        recording('r4', 'Gli anni', 90, { disambiguation: 'live, 1998: Milano', isrcs: ['IT4'] }),
        recording('r5', 'Gli anni', 90, { length: 4000 }),
        recording('r6', 'Gli anni d’oro', 90),
      ],
    );

    expect(found).toEqual({
      mbid: 'r2',
      title: 'Gli Anni',
      artist: '883 & Nek',
      artistMbid: 'a-883',
      lengthMs: 240_000,
      releases: 23,
      isrcs: ['IT2', 'IT1'],
      year: 1995,
    });
  });

  it('Then a song with no recording of its title has none, and bare rows do no harm', () => {
    expect(recordingsOfSongs([song('Q1', 'Gli anni')], [{}, { id: 'r1' }, { title: 'Gli anni' }])).toEqual([null]);
    expect(recordingsOfSongs([song('Q1', 'Gli anni')], [{ id: 'r1', title: 'Gli anni' }])).toEqual([
      {
        mbid: 'r1',
        title: 'Gli anni',
        artist: '',
        artistMbid: '',
        lengthMs: null,
        releases: 0,
        isrcs: [],
        year: null,
      },
    ]);
  });
});

describe('Given the songs of an artist with their recordings', () => {
  /** What MusicBrainz knows of a song, on so many releases, first in this year. */
  const found = (mbid: string, releases: number, year: number | null): SongRecording => ({
    mbid,
    title: mbid,
    artist: '883',
    artistMbid: 'a-883',
    lengthMs: 240_000,
    releases,
    isrcs: [],
    year,
  });
  const known: Record<string, SongRecording | null> = {
    Q1: found('r1', 5, 1996),
    Q2: found('r2', 30, null),
    Q3: found('r3', 1, 1999),
    Q4: found('r2', 30, null),
    Q5: null,
  };
  const songs = [
    song('Q1', 'A', 1, 1995),
    song('Q2', 'B', 1, 1988),
    song('Q3', 'C', 4),
    song('Q4', 'B again'),
    song('Q5', 'D', 9),
    song('Q6', 'E', 9),
  ];

  it('Then the best known have the most articles, then releases, each recording once, with the earlier year', () => {
    expect(bestKnown(songs, ({ id }) => known[id], 9).map(({ titles, mbid, year }) => [titles, mbid, year])).toEqual([
      [['C'], 'r3', 1999],
      [['B'], 'r2', 1988],
      [['A'], 'r1', 1995],
    ]);
  });

  it('Then no more than the number asked are kept', () => {
    expect(bestKnown(songs, ({ id }) => known[id], 1)).toHaveLength(1);
  });
});

describe('Given the famous artists of the atlas', () => {
  const artists: SeedArtist[] = [
    { mbid: 'a-queen', name: 'Queen', italian: false, families: ['rock'], styles: [], listens: 0, rare: false },
    { mbid: 'a-883', name: '883', italian: true, families: ['pop'], styles: [], listens: 0, rare: false },
  ];
  const wikidata = {
    results: {
      bindings: [
        row('a-queen', 'Q1', ['Bohemian Rhapsody'], 64, 1975),
        row('a-queen', 'Q2', ['Radio Ga Ga'], 43, 1984),
        row('a-queen', 'Q9', ['Known to few'], 1, 1984),
        row('a-883', 'Q3', ['Gli anni'], 1, 1995),
      ],
    },
  };

  /** The titles each search of MusicBrainz asked for, after "coded" when it wanted only recordings with a code. */
  const searched = (): string[][] =>
    net.getJson.mock.calls
      .map(([url]) => decodeURIComponent(url))
      .filter(url => url.includes('/recording?'))
      .map(url => [
        ...(url.includes('isrc:*') ? ['coded'] : []),
        ...[...url.matchAll(/recording:"([^"]*)"/g)].map(match => match[1] as string),
      ]);

  it('Then a search cut at 100 recordings is asked again in halves, a song with no code among them all, each once', async () => {
    expect.assertions(4);
    net.getJson.mockImplementation(url => {
      const query = decodeURIComponent(url);
      if (url.startsWith(WIKIDATA_SPARQL_URL)) {
        return Promise.resolve(wikidata);
      }
      const all = [
        recording('r1', 'Bohemian Rhapsody', 90, { isrcs: ['GB1'] }),
        recording('r2', 'Radio Ga Ga', 40, { isrcs: ['GB2'] }),
        recording('r3', 'Gli anni', 20),
      ].filter(({ title, isrcs }) => query.includes(`recording:"${title}"`) && (isrcs ?? !query.includes('isrc:*')));
      return Promise.resolve({ count: all.length > 1 ? 140 : all.length, recordings: all.slice(0, 1) });
    });

    const known = await fetchKnownSongs(artists);

    expect(
      Object.fromEntries(Object.entries(known).map(([mbid, own]) => [mbid, own.map(({ mbid: id }) => id)])),
    ).toEqual({ 'a-queen': ['r1', 'r2'], 'a-883': ['r3'] });
    expect(searched()).toEqual([
      ['coded', 'Bohemian Rhapsody', 'Radio Ga Ga'],
      ['coded', 'Bohemian Rhapsody'],
      ['coded', 'Radio Ga Ga'],
      ['coded', 'Gli anni'],
      ['Gli anni'],
    ]);
    expect(net.getJson.mock.calls.filter(([url]) => url.startsWith(WIKIDATA_SPARQL_URL))).toHaveLength(1);

    net.getJson.mockClear();
    await fetchKnownSongs(artists);
    expect(net.getJson).not.toHaveBeenCalled();
  });

  it('Then a search that fails or answers no list is asked again on the next run', async () => {
    expect.assertions(3);
    net.getJson.mockImplementation(url =>
      url.startsWith(WIKIDATA_SPARQL_URL)
        ? Promise.resolve(wikidata)
        : url.includes('a-queen')
          ? Promise.reject(new Error('503'))
          : Promise.resolve({}),
    );

    expect(await fetchKnownSongs(artists)).toEqual({ 'a-queen': [], 'a-883': [] });
    expect(JSON.stringify(net.say.mock.calls)).toContain('recordings of a-queen: 503');
    net.getJson.mockClear();
    await fetchKnownSongs(artists);
    expect(searched()).toHaveLength(2);
  });

  it('Then a query of Wikidata that fails is logged and asked again on the next run', async () => {
    expect.assertions(2);
    net.getJson.mockRejectedValue(new Error('504'));

    expect(await fetchKnownSongs(artists)).toEqual({ 'a-queen': [], 'a-883': [] });
    await fetchKnownSongs(artists);
    expect(net.getJson).toHaveBeenCalledTimes(2);
  });
});
