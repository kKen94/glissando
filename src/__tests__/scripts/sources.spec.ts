import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ATLAS_PLAN,
  LISTENBRAINZ_API_URL,
  LISTENBRAINZ_LABS_URL,
  MUSICBRAINZ_API_URL,
  RECCOBEATS_API_URL,
  SIMILAR_ARTISTS_ALGORITHM,
  WIKIDATA_SPARQL_URL,
  WIKIDATA_TIMEOUT_MS,
} from '@constants';
import type { FeaturesRow, RecordingMetadata, SimilarArtistRow } from '@models';

import { fetchArtistCandidates, fetchArtists } from '../../../scripts/atlas/artists';
import type { Chosen, Radio, SeedArtist } from '../../../scripts/atlas/atlas-build.model';
import {
  fetchCandidates,
  fetchMetadata,
  fetchNeighbours,
  fetchSound,
  fetchYears,
  radioKey,
} from '../../../scripts/atlas/sources';

/** The network and the cache of the script, in memory: each test gives the answers, and reads the files written. */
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

/** The addresses asked so far, in order. */
const requested = (): string[] => net.getJson.mock.calls.map(([url]) => url);

/** A chosen song by Lucio Dalla, with these codes. */
const chosen = (mbid: string, isrcs: readonly string[] = []): Chosen => ({
  mbid,
  title: `Song ${mbid}`,
  artist: 'Lucio Dalla',
  artistMbid: 'a-dalla',
  area: 'Italy',
  year: 1986,
  lengthMs: 240_000,
  isrcs,
  popularity: 50,
  families: ['songwriters'],
  styles: [],
  italian: true,
});

const features = (isrc: string): FeaturesRow => ({
  isrc,
  valence: 0.3,
  energy: 0.4,
  danceability: 0.5,
  acousticness: 0.6,
  instrumentalness: 0,
  speechiness: 0.04,
  mode: 1,
});

beforeEach(() => {
  net.files.clear();
  net.getJson.mockReset();
  net.say.mockClear();
  net.listenBrainzToken.mockReset();
  net.listenBrainzToken.mockReturnValue(null);
});

describe('Given the radios the candidates come from', () => {
  const radio: Radio = { family: 'rock', style: 'classicRock', tags: ['classic rock'], count: 40 };

  it('Then the key of an answer in the cache changes with the popularity window, so a new window asks again', () => {
    expect(radioKey(radio, { from: 40, to: 100 })).not.toBe(radioKey(radio, { from: 20, to: 100 }));
    expect(radioKey(radio, { from: 40, to: 100 })).toBe(radioKey({ ...radio }, { from: 40, to: 100 }));
  });

  it('Then each radio is asked once with the window of the plan, and the next run reads its answer from the cache', async () => {
    expect.assertions(3);
    net.getJson.mockResolvedValue([{ recording_mbid: 'r1', percent: 80 }]);
    const window = `&pop_begin=${ATLAS_PLAN.popularity.from}&pop_end=${ATLAS_PLAN.popularity.to}&`;

    await fetchCandidates();
    const first = requested();
    net.getJson.mockClear();
    const candidates = await fetchCandidates();

    expect(first.length).toBeGreaterThan(0);
    expect(first.filter(url => !url.includes(window))).toEqual([]);
    expect([requested(), candidates.map(candidate => candidate.mbid)]).toEqual([[], ['r1']]);
  });
});

describe('Given the details of the candidates', () => {
  it('Then each keeps the year of the release ListenBrainz names, for the merge to fall back on', async () => {
    expect.assertions(1);
    const details: RecordingMetadata = {
      artist: { name: 'Queen', artists: [{ artist_mbid: 'a-queen', name: 'Queen', area: 'United Kingdom' }] },
      recording: { name: 'Killer Queen', length: 180_000, isrcs: ['GBUM71029604'] },
      release: { year: 1986 },
    };
    net.getJson.mockResolvedValue({ r1: details });

    expect((await fetchMetadata(['r1']))['r1']?.year).toBe(1986);
  });
});

describe('Given the sound of the chosen songs', () => {
  it('Then a batch asked by code that fails is not searched by title, and is asked by code again on the next run', async () => {
    expect.assertions(4);
    const songs = [chosen('m1', ['ITB001']), chosen('m2', ['ITB002'])];
    const byCode = `${RECCOBEATS_API_URL}/audio-features?ids=ITB001,ITB002`;
    // ReccoBeats times out on the codes; a search by title would find nothing.
    net.getJson.mockImplementation(url =>
      url.includes('/audio-features') ? Promise.reject(new Error('timeout')) : Promise.resolve({ content: [] }),
    );

    await fetchSound(songs);

    expect(requested()).toEqual([byCode]);
    expect(net.files.get('sound.json')).toBeUndefined();

    net.getJson.mockReset();
    net.getJson.mockResolvedValue({ content: [features('ITB001'), features('ITB002')] });
    const sound = await fetchSound(songs);

    expect(requested()).toEqual([byCode]);
    expect(Object.keys(sound)).toEqual(['m1', 'm2']);
  });
});

describe('Given the artists of the chosen songs', () => {
  it('Then each keeps its whole list of neighbours, the closest first, each once, never itself', async () => {
    expect.assertions(3);
    net.files.set('similar.json', { a9: ['a1'] });
    const rows: SimilarArtistRow[] = [
      { reference_mbid: 'a1', artist_mbid: 'a3', score: 0.5 },
      { reference_mbid: 'a1', artist_mbid: 'a2', score: 0.9 },
      { reference_mbid: 'a1', artist_mbid: 'a3', score: 0.7 },
      { reference_mbid: 'a1', artist_mbid: 'a1', score: 1 },
      { reference_mbid: 'a1', score: 0.8 },
      { reference_mbid: 'a2', artist_mbid: 'a-not-chosen', score: 0.4 },
    ];
    net.getJson.mockResolvedValue(rows);

    const near = await fetchNeighbours(['a1', 'a2', 'a9']);

    expect(requested()).toEqual([
      `${LISTENBRAINZ_LABS_URL}/similar-artists/json?artist_mbids=a1&artist_mbids=a2&algorithm=${SIMILAR_ARTISTS_ALGORITHM}`,
    ]);
    expect(near).toEqual({ a9: ['a1'], a1: ['a2', 'a3'], a2: ['a-not-chosen'] });
    expect(net.files.get('similar.json')).toEqual(near);
  });

  it('Then a list keeps the 100 closest', async () => {
    expect.assertions(1);
    net.getJson.mockResolvedValue(
      Array.from({ length: 150 }, (_, index) => ({
        reference_mbid: 'a1',
        artist_mbid: `n${index}`,
        score: 1 - index / 1000,
      })),
    );

    expect((await fetchNeighbours(['a1']))['a1']).toEqual(Array.from({ length: 100 }, (_, index) => `n${index}`));
  });
});

describe('Given the chosen songs to date', () => {
  const songs = Array.from({ length: 250 }, (_, index) => chosen(`m${index}`));
  const search = (from: number, to: number): string =>
    `${MUSICBRAINZ_API_URL}/recording?query=` +
    encodeURIComponent(
      `rid:(${songs
        .slice(from, to)
        .map(song => song.mbid)
        .join(' OR ')})`,
    ) +
    '&fmt=json&limit=100';

  it('Then MusicBrainz is searched 100 recordings at a time, at most once a second, and keeps each year it gives', async () => {
    expect.assertions(3);
    net.getJson.mockImplementation(url =>
      url === search(0, 100)
        ? Promise.resolve({ recordings: [{ id: 'm0', 'first-release-date': '1974-10-11' }, { id: 'm1' }] })
        : Promise.resolve({ recordings: [] }),
    );

    const years = await fetchYears(songs);

    expect(requested()).toEqual([search(0, 100), search(100, 200), search(200, 250)]);
    expect(net.getJson.mock.calls.filter(([, gapMs]) => gapMs < 1000)).toEqual([]);
    expect([years['m0'], years['m1'], years['m99'], years['m249'], net.files.get('years.json')]).toEqual([
      1974,
      null,
      null,
      null,
      years,
    ]);
  });

  it('Then a search that fails, or answers no list, is asked again on the next run, and the others are not', async () => {
    expect.assertions(3);
    net.getJson.mockImplementation(url =>
      url === search(100, 200)
        ? Promise.reject(new Error('503 for the search'))
        : Promise.resolve(url === search(200, 250) ? { error: 'busy' } : { recordings: [] }),
    );

    const years = await fetchYears(songs);

    expect(['m0' in years, 'm100' in years, 'm200' in years]).toEqual([true, false, false]);

    net.getJson.mockReset();
    net.getJson.mockResolvedValue({ recordings: [] });
    await fetchYears(songs);

    expect(requested()).toEqual([search(100, 200), search(200, 250)]);
    expect(Object.keys(net.files.get('years.json') as object)).toHaveLength(250);
  });
});

describe('Given the famous artists of Wikidata', () => {
  it('Then the Italian ones come first with the genres of their tags, and ListenBrainz is asked of each artist once', async () => {
    expect.assertions(6);
    net.getJson.mockImplementation(url => {
      if (url.startsWith(WIKIDATA_SPARQL_URL) && decodeURIComponent(url).includes('rdfs:label')) {
        // Wikidata knows Madonna's genre, and none of Sophia Loren's.
        return Promise.resolve({
          results: { bindings: [{ mbid: { value: 'us1' }, label: { value: 'Pop music' } }] },
        });
      }
      if (url.startsWith(WIKIDATA_SPARQL_URL)) {
        const query = decodeURIComponent(url);
        // With a label, Wikidata finds the second Italian artist; with a genre, the first, which has more articles.
        const found: [string, string][] = query.includes('wdt:P27')
          ? query.includes('wdt:P264')
            ? [['it2', '50']]
            : [['it1', '90']]
          : [
              ['us1', '300'],
              ['it1', '90'],
            ];
        return Promise.resolve({
          results: { bindings: found.map(([value, n]) => ({ mbid: { value }, n: { value: n } })) },
        });
      }
      return Promise.resolve([
        { artist_mbid: 'it1', name: 'Vasco Rossi', area: 'Italy', tag: { artist: [{ tag: 'rock', count: 3 }] } },
        { artist_mbid: 'it2', name: 'Sophia Loren', area: 'Italy', tag: { artist: [{ count: 2 }] } },
        { artist_mbid: 'us1', name: 'Madonna', area: 'United States', tag: { artist: [{ tag: 'pop' }] } },
      ]);
    });

    const artists = await fetchArtists();

    // Sophia Loren's only tag has no name, and Madonna's no count: neither gives a genre, so Wikidata is asked theirs.
    expect(artists).toEqual([
      { mbid: 'it1', name: 'Vasco Rossi', italian: true, families: ['rock'], styles: [] },
      { mbid: 'us1', name: 'Madonna', italian: false, families: ['pop'], styles: [] },
    ]);
    expect(requested().filter(url => url.includes('/metadata/artist/'))).toEqual([
      'https://api.listenbrainz.org/1/metadata/artist/?artist_mbids=it1,it2,us1&inc=tag',
    ]);
    expect(requested().filter(url => url.startsWith(WIKIDATA_SPARQL_URL))).toHaveLength(5);
    expect(
      requested()
        .map(url => decodeURIComponent(url))
        .filter(query => query.includes('rdfs:label'))
        .map(query => /VALUES \?mbid \{ ([^}]*) \}/u.exec(query)?.[1]),
    ).toEqual(['"it2" "us1"']);
    expect(net.getJson.mock.calls[0]?.[2]).toBe(WIKIDATA_TIMEOUT_MS);

    // Both answers are in the cache now: a second run asks nothing.
    net.getJson.mockClear();
    await fetchArtists();
    expect(requested()).toEqual([]);
  });
});

describe('Given the songs of the famous artists', () => {
  const queen: SeedArtist = {
    mbid: 'a-queen',
    name: 'Queen',
    italian: false,
    families: ['rock'],
    styles: ['hardRock'],
  };

  /** The details of a recording by Queen with this title. */
  const details = (title: string): RecordingMetadata => ({
    artist: { name: 'Queen', artists: [{ artist_mbid: 'a-queen', name: 'Queen', area: 'United Kingdom' }] },
    recording: { name: title, length: 200_000, isrcs: [] },
    release: { year: 1975 },
  });

  /** What Wikidata and MusicBrainz say of the songs with an article: these titles, or none; null for another address. */
  const known = (url: string, titles: readonly string[] = []): Promise<unknown> | null => {
    if (url.startsWith(WIKIDATA_SPARQL_URL)) {
      const bindings = titles.map((title, index) => ({
        mbid: { value: 'a-queen' },
        song: { value: `http://www.wikidata.org/entity/Q${index}` },
        titles: { value: title },
        n: { value: String(50 - index) },
        year: { value: '1974' },
      }));
      return Promise.resolve({ results: { bindings } });
    }
    return url.startsWith(MUSICBRAINZ_API_URL)
      ? Promise.resolve({
          count: titles.length,
          recordings: titles.map((title, index) => ({
            id: `k${index}`,
            title,
            length: 200_000,
            isrcs: [`GB${index}`],
            releases: [{}],
            'artist-credit': [{ name: 'Queen', artist: { id: 'a-queen' } }],
          })),
        })
      : null;
  };

  it('Then those with an article come first, with their details and their year, and a token adds only other songs', async () => {
    expect.assertions(5);
    net.listenBrainzToken.mockReturnValue('token-1');
    net.getJson.mockImplementation(
      url =>
        known(url, ['Bohemian Rhapsody', 'Killer Queen']) ??
        Promise.resolve(
          url.includes('/popularity/')
            ? [{ recording_mbid: 'r1' }, { recording_mbid: 'r2' }]
            : { r1: details('Killer Queen'), r2: details('Don’t Stop Me Now') },
        ),
    );

    const candidates = await fetchArtistCandidates([queen]);

    expect(candidates.map(({ mbid }) => mbid)).toEqual(['k0', 'k1', 'r2']);
    expect(candidates[2]).toEqual({
      mbid: 'r2',
      popularity: 100,
      families: ['rock'],
      styles: ['hardRock'],
      italianRadio: false,
    });
    expect((net.files.get('metadata.json') as Record<string, unknown>)['k0']).toEqual({
      mbid: 'k0',
      title: 'Bohemian Rhapsody',
      artist: 'Queen',
      artistMbid: 'a-queen',
      area: '',
      year: 1974,
      lengthMs: 200_000,
      isrcs: ['GB0'],
    });
    expect(net.files.get('years.json')).toEqual({ k0: 1974, k1: 1974 });
    expect(requested().filter(url => url.includes('/metadata/recording/') && url.includes('k0'))).toEqual([]);
  });

  it('Then without a token an artist gives those alone, and ListenBrainz is not asked', async () => {
    expect.assertions(2);
    net.getJson.mockImplementation(url => known(url, ['Killer Queen']) ?? Promise.reject(new Error('not expected')));

    expect((await fetchArtistCandidates([queen])).map(({ mbid }) => mbid)).toEqual(['k0']);
    expect(requested().filter(url => url.startsWith(LISTENBRAINZ_API_URL))).toEqual([]);
  });

  it('Then an artist with enough of them asks for no other, even with a token', async () => {
    expect.assertions(2);
    net.listenBrainzToken.mockReturnValue('token-1');
    const titles = Array.from({ length: ATLAS_PLAN.listened.upTo }, (_, index) => `Song ${index}`);
    net.getJson.mockImplementation(url => known(url, titles) ?? Promise.reject(new Error('not expected')));

    expect(await fetchArtistCandidates([queen])).toHaveLength(titles.length);
    expect(requested().filter(url => url.startsWith(LISTENBRAINZ_API_URL))).toEqual([]);
  });

  it('Then with a token each artist gives its most listened recordings, asked once with the token in a header', async () => {
    expect.assertions(4);
    net.listenBrainzToken.mockReturnValue('token-1');
    net.getJson.mockImplementation(
      url =>
        known(url) ??
        Promise.resolve(
          url.includes('/popularity/top-recordings-for-artist/a-queen')
            ? [
                { recording_mbid: 'r0', total_listen_count: 2_265_390 },
                { recording_mbid: 'r2', total_listen_count: 1_400_000 },
                { recording_mbid: 'r3', total_listen_count: 1_338_249 },
              ]
            : { r0: details('Bohemian Rhapsody'), r2: details('Killer Queen (Live)'), r3: details('Killer Queen') },
        ),
    );

    const candidates = await fetchArtistCandidates([queen]);

    expect(candidates.map(candidate => candidate.mbid)).toEqual(['r0', 'r3']);
    expect(
      net.getJson.mock.calls.filter(([url]) => url.includes('/popularity/')).map(([, , , headers]) => headers),
    ).toEqual([{ Authorization: 'Token token-1' }]);
    expect(requested().filter(url => url.includes('/lb-radio/'))).toEqual([]);

    net.getJson.mockClear();
    await fetchArtistCandidates([queen]);
    expect(requested()).toEqual([]);
  });

  it('Then a token ListenBrainz refuses stops the phase, and no message shows the token', async () => {
    expect.assertions(2);
    net.listenBrainzToken.mockReturnValue('token-1');
    net.getJson.mockImplementation(
      url =>
        known(url) ??
        Promise.reject(new Error(`401 for ${LISTENBRAINZ_API_URL}/popularity/top-recordings-for-artist/a-queen`)),
    );

    await expect(fetchArtistCandidates([queen])).rejects.toThrow('refused the token');
    expect(JSON.stringify(net.say.mock.calls)).not.toContain('token-1');
  });

  it('Then an artist whose recordings fail is logged without the token, and asked again on the next run', async () => {
    expect.assertions(3);
    net.listenBrainzToken.mockReturnValue('token-1');
    net.getJson.mockImplementation(
      url =>
        known(url) ??
        Promise.reject(new Error(`500 for ${LISTENBRAINZ_API_URL}/popularity/top-recordings-for-artist/a-queen`)),
    );

    await fetchArtistCandidates([queen]);

    expect(JSON.stringify(net.say.mock.calls)).toContain('artist tops of Queen: 500');
    expect(JSON.stringify(net.say.mock.calls)).not.toContain('token-1');
    net.getJson.mockClear();
    await fetchArtistCandidates([queen]);
    expect(requested().filter(url => url.includes('/popularity/'))).toHaveLength(1);
  });
});
