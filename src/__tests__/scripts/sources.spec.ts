import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  LISTENBRAINZ_API_URL,
  LISTENBRAINZ_LABS_URL,
  MUSICBRAINZ_API_URL,
  RECCOBEATS_API_URL,
  SIMILAR_ARTISTS_ALGORITHM,
  WIKIDATA_SPARQL_URL,
  WIKIDATA_TIMEOUT_MS,
} from '@constants';
import type { FeaturesRow, OpenRecording, RecordingMetadata, SimilarArtistRow } from '@models';

import { fetchArtists, fetchCandidates } from '../../../scripts/atlas/artists';
import type { Candidate, Chosen, SeedArtist, TopRecordingRow } from '../../../scripts/atlas/atlas-build.model';
import { fetchMetadata, fetchNeighbours, fetchSound, fetchYears } from '../../../scripts/atlas/sources';

/** The network and the cache of the script, in memory: each test gives the answers, and reads the files written. */
const net = vi.hoisted(() => {
  const files = new Map<string, unknown>();
  return {
    files,
    CACHE: '/cache',
    getJson:
      vi.fn<
        (
          url: string,
          gapMs: number,
          timeoutMs?: number,
          headers?: Readonly<Record<string, string>>,
          body?: { readonly artist_mbids: readonly string[] },
        ) => Promise<unknown>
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
  listens: 50,
  listeners: 5,
  famous: false,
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

    await fetchSound(songs, new Set());

    expect(requested()).toEqual([byCode]);
    expect(net.files.get('sound.json')).toEqual({});

    net.getJson.mockReset();
    net.getJson.mockResolvedValue({ content: [features('ITB001'), features('ITB002')] });
    const sound = await fetchSound(songs, new Set());

    expect(requested()).toEqual([byCode]);
    expect(Object.keys(sound)).toEqual(['m1', 'm2']);
  });

  describe('When an artist has a song it knows by the code, and others it does not', () => {
    const url = RECCOBEATS_API_URL;
    const songs = [chosen('m1', ['ITB001']), { ...chosen('m2'), title: 'L’anno che verrà' }, chosen('m3')];

    /** ReccoBeats with a list of so many pages, whose second one has the song with an apostrophe. */
    const answerWith = (totalPages: number): void => {
      net.getJson.mockImplementation(asked => {
        const answers: Readonly<Record<string, unknown>> = {
          [`${url}/audio-features?ids=ITB001`]: { content: [features('ITB001')] },
          [`${url}/track?ids=ITB001`]: {
            content: [
              { artists: [{ id: 'other', name: 'Lucio Dalla' }] },
              {
                artists: [
                  { id: 'ron', name: 'Ron' },
                  { id: 'dalla', name: 'Lucio Dalla' },
                ],
              },
              {
                artists: [
                  { id: 'ron', name: 'Ron' },
                  { id: 'dalla', name: 'Lucio Dalla' },
                ],
              },
              { artists: [{ id: 'ron', name: 'Ron' }] },
            ],
          },
          [`${url}/artist/dalla/track?page=0&size=50`]: { totalPages, content: [{ id: 't0', trackTitle: 'Caruso' }] },
          [`${url}/artist/dalla/track?page=1&size=50`]: {
            totalPages,
            content: [{ id: 't1', trackTitle: "L'Anno Che Verrà - Remastered 2009" }, { trackTitle: 'Song m3' }],
          },
          [`${url}/audio-features?ids=t1`]: { content: [{ ...features(''), id: 't1' }] },
        };
        return Promise.resolve(answers[asked] ?? { content: [] });
      });
    };
    const lists = (): string[] => requested().filter(asked => asked.includes('/artist/'));

    it('Then they come from the list of all its tracks, under the id that code has, not under a namesake', async () => {
      expect.assertions(4);
      answerWith(2);

      const sound = await fetchSound(songs, new Set());

      expect(Object.keys(sound)).toEqual(['m1', 'm2']);
      expect(lists()).toEqual([0, 1].map(page => `${url}/artist/dalla/track?page=${page}&size=50`));
      // Only the song the list has not is searched by title.
      expect(requested().filter(asked => asked.includes('/track/search'))).toHaveLength(1);
      net.getJson.mockClear();
      await fetchSound([...songs, chosen('m4')], new Set());
      expect(lists()).toEqual([]);
    });

    it('Then a list much too long for the songs to find is left after a page', async () => {
      expect.assertions(1);
      answerWith(96);

      await fetchSound(songs, new Set());

      expect(lists()).toHaveLength(1);
    });

    it('Then a list that fails is asked again on the next run', async () => {
      expect.assertions(3);
      net.getJson.mockImplementation(asked =>
        asked.includes('/track?ids=')
          ? Promise.reject(new Error('timeout'))
          : Promise.resolve({ content: asked.includes('ITB001') ? [features('ITB001')] : [] }),
      );

      await fetchSound(songs, new Set());

      expect(net.say).toHaveBeenCalledWith('the tracks of Lucio Dalla: timeout');
      expect(net.files.get('listed.json')).toEqual({});
      net.getJson.mockClear();
      answerWith(2);
      await fetchSound([...songs, chosen('m4')], new Set());
      expect(lists()).toHaveLength(2);
    });
  });

  it('Then a song without a code is searched by its title as people type it, with a straight apostrophe', async () => {
    expect.assertions(2);
    const song = { ...chosen('m1'), title: 'L’anno che verrà' };
    const track = { id: 't1', trackTitle: "L'Anno Che Verrà", artists: [{ name: 'Lucio Dalla' }] };
    net.getJson.mockImplementation(url =>
      Promise.resolve({ content: url.includes('/track/search') ? [track] : [features('ITB001')] }),
    );

    const sound = await fetchSound([song], new Set());

    expect(requested()[0]).toBe(`${RECCOBEATS_API_URL}/track/search?searchText=L'anno%20che%20verr%C3%A0&size=50`);
    expect(Object.keys(sound)).toEqual(['m1']);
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

/** The rows of an answer of Wikidata, one for each value. */
const bindings = (rows: readonly Readonly<Record<string, string>>[]): unknown => ({
  results: {
    bindings: rows.map(row => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, { value }]))),
  },
});

describe('Given the artists people listen to', () => {
  /** What each service answers about four artists and their neighbours; a test changes what it needs. */
  const answers = {
    italian: ['it1', 'it2', 'it3'],
    famous: ['us1'],
    near: [
      { reference_mbid: 'us1', artist_mbid: 'us2', score: 0.9 },
      { reference_mbid: 'it2', artist_mbid: 'us1', score: 0.8 },
      { reference_mbid: 'it2', artist_mbid: 'it1', score: 0.7 },
    ] as SimilarArtistRow[],
    listens: {
      it1: 90_000,
      it2: 5000,
      it3: 10,
      us1: 8_000_000,
      us2: 700_000,
      us3: 400_000,
      cu1: 600,
    } as Record<string, number>,
  };
  const answer = (url: string, body?: { readonly artist_mbids: readonly string[] }): unknown => {
    const query = decodeURIComponent(url);
    if (url.startsWith(WIKIDATA_SPARQL_URL)) {
      // Wikidata knows the genre of the second artist of the others, and none of the Italian one with no tag.
      if (query.includes('rdfs:label')) {
        return bindings([{ mbid: 'us2', label: 'Pop music' }]);
      }
      // By occupation, the second Italian one writes its songs; by its works, none of these scores TV series.
      const ids = query.includes('wdt:P106') ? ['it2'] : answers.italian;
      return bindings((query.includes('wdt:P86') ? ['nobody'] : ids).map(mbid => ({ mbid })));
    }
    if (url.startsWith(MUSICBRAINZ_API_URL)) {
      const artists = query.includes('"salsa"')
        ? [{ id: 'cu1', name: 'Celia Cruz', tags: [{ name: 'salsa', count: 4 }] }]
        : [];
      return { count: artists.length, artists };
    }
    if (url.includes('/stats/sitewide/artists')) {
      return { payload: { artists: [...answers.famous.map(artist_mbid => ({ artist_mbid })), { artist_mbid: null }] } };
    }
    if (url.includes('/similar-artists/')) {
      return answers.near;
    }
    if (url.includes('/popularity/artist')) {
      return (body?.artist_mbids ?? []).map(mbid => ({ artist_mbid: mbid, total_listen_count: answers.listens[mbid] }));
    }
    return [
      { artist_mbid: 'it1', name: 'Vasco Rossi', area: 'Italy', tag: { artist: [{ tag: 'rock', count: 3 }] } },
      { artist_mbid: 'it2', name: 'Calcutta', area: 'Latina', tag: { artist: [{ count: 2 }] } },
      { artist_mbid: 'us1', name: 'Radiohead', area: 'United Kingdom', tag: { artist: [{ tag: 'rock', count: 9 }] } },
      { artist_mbid: 'us2', name: 'Madonna', area: 'United States', tag: { artist: [{ tag: 'pop' }] } },
    ];
  };

  beforeEach(() => {
    net.listenBrainzToken.mockReturnValue('token-1');
    net.getJson.mockImplementation((url, _gap, _timeout, _headers, body) => Promise.resolve(answer(url, body)));
  });

  it('Then the Italian ones come first, then the most listened, those near them, and those of a genre with few', async () => {
    expect.assertions(5);

    const artists = await fetchArtists();

    expect(artists).toEqual([
      { mbid: 'it1', name: 'Vasco Rossi', italian: true, families: ['rock'], styles: [], listens: 90_000, rare: false },
      // Nobody gave it a genre: it takes the one its two neighbours have, and Wikidata says it writes its songs, as few
      // of the others do.
      {
        mbid: 'it2',
        name: 'Calcutta',
        italian: true,
        families: ['rock', 'songwriters'],
        styles: ['italianSongwriters'],
        listens: 5000,
        rare: true,
      },
      {
        mbid: 'us1',
        name: 'Radiohead',
        italian: false,
        families: ['rock'],
        styles: [],
        listens: 8_000_000,
        rare: false,
      },
      // Its tag has no count, so Wikidata gives its genre.
      { mbid: 'us2', name: 'Madonna', italian: false, families: ['pop'], styles: [], listens: 700_000, rare: false },
      // Nobody is near it: it comes because few of the others play salsa.
      {
        mbid: 'cu1',
        name: 'Celia Cruz',
        italian: false,
        families: ['latin'],
        styles: ['salsa'],
        listens: 600,
        rare: true,
      },
    ]);
    expect(requested().filter(url => url.includes('/stats/sitewide/artists?range=all_time&count=1000'))).toHaveLength(
      1,
    );
    expect(requested().filter(url => url.includes('/metadata/artist/'))).toEqual([
      `${LISTENBRAINZ_API_URL}/metadata/artist/?artist_mbids=it1,it2,us1,us2&inc=tag`,
    ]);
    expect(net.getJson.mock.calls[0]?.[2]).toBe(WIKIDATA_TIMEOUT_MS);

    // Every answer is in the cache now: a second run asks nothing.
    net.getJson.mockClear();
    await fetchArtists();

    expect(requested()).toEqual([]);
  });

  it('Then a well-known artist near none of the most famous ones comes from those near the others', async () => {
    expect.assertions(1);
    net.getJson.mockImplementation((url, _gap, _timeout, _headers, body) =>
      Promise.resolve(
        url.includes('/similar-artists/') && url.includes('artist_mbids=us2')
          ? [{ reference_mbid: 'us2', artist_mbid: 'us3', score: 0.9 }]
          : url.includes('/metadata/artist/')
            ? [
                ...(answer(url) as object[]),
                { artist_mbid: 'us3', name: 'Sade', tag: { artist: [{ tag: 'soul', count: 3 }] } },
              ]
            : answer(url, body),
      ),
    );

    expect((await fetchArtists()).map(({ name }) => name)).toContain('Sade');
  });

  it('Then the token goes only in the header of the request that needs it, and no message shows it', async () => {
    expect.assertions(3);

    await fetchArtists();
    const withToken = net.getJson.mock.calls.filter(([, , , headers]) => headers !== undefined);

    expect(withToken.map(([url, , , headers, body]) => [url, headers, body])).toEqual([
      [
        `${LISTENBRAINZ_API_URL}/popularity/artist`,
        { Authorization: 'Token token-1' },
        { artist_mbids: ['it1', 'it2', 'it3', 'us1', 'us2'] },
      ],
      [`${LISTENBRAINZ_API_URL}/popularity/artist`, { Authorization: 'Token token-1' }, { artist_mbids: ['cu1'] }],
    ]);
    expect(requested().join()).not.toContain('token-1');
    expect(JSON.stringify([net.say.mock.calls, ...net.files.values()])).not.toContain('token-1');
  });

  it('Then an id ListenBrainz refuses counts no listens, and the others of its request keep theirs', async () => {
    expect.assertions(2);
    net.getJson.mockImplementation((url, _gap, _timeout, _headers, body) =>
      body?.artist_mbids.includes('it3') === true
        ? Promise.reject(new Error(`400 for ${url}`))
        : Promise.resolve(answer(url, body)),
    );

    await fetchArtists();

    expect(net.files.get('artist-listens.json')).toEqual({
      it1: 90_000,
      it2: 5000,
      it3: 0,
      us1: 8_000_000,
      us2: 700_000,
      cu1: 600,
    });
    expect(net.getJson.mock.calls.filter(([url]) => url.includes('/popularity/artist'))).toHaveLength(6);
  });

  it('Then a request that fails is asked again on the next run', async () => {
    expect.assertions(2);
    net.getJson.mockImplementation((url, _gap, _timeout, _headers, body) =>
      url.includes('range=week') || url.includes('/popularity/artist')
        ? Promise.reject(new Error(`503 for ${url}`))
        : Promise.resolve(answer(url, body)),
    );

    expect(await fetchArtists()).toEqual([]);

    net.getJson.mockClear();
    await fetchArtists();

    expect(requested().filter(url => url.includes('/stats/') || url.includes('/popularity/'))).toEqual([
      `${LISTENBRAINZ_API_URL}/stats/sitewide/artists?range=week&count=1000`,
      `${LISTENBRAINZ_API_URL}/popularity/artist`,
      // Those near the artists chosen, and those of a genre with few.
      `${LISTENBRAINZ_API_URL}/popularity/artist`,
      `${LISTENBRAINZ_API_URL}/popularity/artist`,
    ]);
  });

  it('Then without a token, or when Wikidata names nobody, the phase stops and keeps nothing', async () => {
    expect.assertions(4);
    net.listenBrainzToken.mockReturnValue(null);

    await expect(fetchArtists()).rejects.toThrow('user token');
    expect(requested()).toEqual([]);

    net.listenBrainzToken.mockReturnValue('token-1');
    net.getJson.mockResolvedValue(null);

    await expect(fetchArtists()).rejects.toThrow('no Italian artist');
    expect(net.files.size).toBe(0);
  });
});

describe('Given the songs of the artists', () => {
  const queen: SeedArtist = {
    mbid: 'a-queen',
    name: 'Queen',
    italian: false,
    families: ['rock'],
    styles: ['hardRock'],
    listens: 8_000_000,
    rare: false,
  };
  const TOPS = `${LISTENBRAINZ_API_URL}/popularity/top-recordings-for-artist/a-queen`;
  const NOTHING_KEPT = { candidates: [], metadata: {} };

  /** One of Queen's most listened recordings. */
  const top = (recording_mbid: string, recording_name: string, total_listen_count: number): TopRecordingRow => ({
    recording_mbid,
    recording_name,
    total_listen_count,
    total_user_count: total_listen_count / 10,
    artist_mbids: ['a-queen'],
    length: 200_000,
  });

  /** Wikidata and MusicBrainz know these songs with an article; ListenBrainz gives these most listened recordings. */
  const answer = (titles: readonly string[], tops: () => Promise<unknown>): void => {
    net.getJson.mockImplementation(url => {
      if (url.startsWith(WIKIDATA_SPARQL_URL)) {
        return Promise.resolve(
          bindings(
            titles.map((title, place) => ({
              mbid: 'a-queen',
              song: `http://www.wikidata.org/entity/Q${place}`,
              titles: title,
              n: String(50 - place),
              year: '1974',
            })),
          ),
        );
      }
      if (url.startsWith(MUSICBRAINZ_API_URL)) {
        return Promise.resolve({
          count: titles.length,
          recordings: titles.map((title, place) => ({
            id: `k${place}`,
            title,
            length: 200_000,
            isrcs: [`GB${place}`],
            releases: [{}],
            'artist-credit': [{ name: 'Queen', artist: { id: 'a-queen' } }],
          })),
        });
      }
      return url === TOPS ? tops() : Promise.reject(new Error(`not expected: ${url}`));
    });
  };

  beforeEach(() => net.listenBrainzToken.mockReturnValue('token-1'));

  it('Then those with an article come first, then the most listened ones that are not among them, with their listens', async () => {
    expect.assertions(3);
    answer(['Bohemian Rhapsody', 'Killer Queen'], () =>
      Promise.resolve([
        top('r3', 'Killer Queen (Remastered 2011)', 700_000),
        top('r1', 'Don’t Stop Me Now', 900_000),
        top('r2', 'Seldom heard', 10),
      ]),
    );
    const own = { families: ['rock'], styles: ['hardRock'], italian: false };

    expect(await fetchCandidates([queen], NOTHING_KEPT)).toEqual([
      { mbid: 'k0', listens: 0, listeners: 0, famous: true, ...own },
      { mbid: 'k1', listens: 700_000, listeners: 70_000, famous: true, ...own },
      { mbid: 'r1', listens: 900_000, listeners: 90_000, famous: false, ...own },
    ]);
    // Their details and years are kept, so no phase asks for them again.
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
  });

  it('Then a song of the atlas before counts the people who listen to it now, and one of another artist nobody', async () => {
    expect.assertions(1);
    answer([], () => Promise.resolve([top('r1', 'Killer Queen (Remastered 2011)', 700_000), top('r2', '’39', 10)]));
    const of = (mbid: string, title: string, artistMbid: string): [Candidate, OpenRecording] => [
      { mbid, listens: 0, listeners: 0, famous: false, families: ['pop'], styles: [], italian: false },
      { mbid, title, artist: '', artistMbid, area: '', year: null, lengthMs: null, isrcs: [] },
    ];
    const songs = [of('kept:1', 'Killer Queen', 'a-queen'), of('kept:2', 'Volare', 'a-modugno')];
    const kept = {
      candidates: songs.map(([candidate]) => candidate),
      metadata: Object.fromEntries(songs.map(([, recording]) => [recording.mbid, recording])),
    };

    expect((await fetchCandidates([queen], kept)).map(({ mbid, listeners }) => [mbid, listeners])).toEqual([
      ['kept:1', 70_000],
      ['kept:2', 0],
      ['r1', 70_000],
    ]);
  });

  it('Then the most listened recordings of an artist are asked once, with the token in a header', async () => {
    expect.assertions(2);
    answer([], () => Promise.resolve([top('r1', 'Killer Queen', 900_000)]));

    await fetchCandidates([queen], NOTHING_KEPT);

    expect(net.getJson.mock.calls.filter(([url]) => url === TOPS).map(([, , , headers]) => headers)).toEqual([
      { Authorization: 'Token token-1' },
    ]);

    net.getJson.mockClear();
    await fetchCandidates([queen], NOTHING_KEPT);

    expect(requested()).toEqual([]);
  });

  it('Then without a token the phase stops before asking anything', async () => {
    expect.assertions(2);
    net.listenBrainzToken.mockReturnValue(null);

    await expect(fetchCandidates([queen], NOTHING_KEPT)).rejects.toThrow('user token');
    expect(requested()).toEqual([]);
  });

  it('Then a token ListenBrainz refuses stops the phase, and no message shows the token', async () => {
    expect.assertions(2);
    answer([], () => Promise.reject(new Error(`401 for ${TOPS}`)));

    await expect(fetchCandidates([queen], NOTHING_KEPT)).rejects.toThrow('refused the token');
    expect(JSON.stringify(net.say.mock.calls)).not.toContain('token-1');
  });

  it('Then an artist whose recordings fail is logged without the token, and asked again on the next run', async () => {
    expect.assertions(3);
    answer([], () => Promise.reject(new Error(`500 for ${TOPS}`)));

    await fetchCandidates([queen], NOTHING_KEPT);

    expect(JSON.stringify(net.say.mock.calls)).toContain('artist tops of Queen: 500');
    expect(JSON.stringify(net.say.mock.calls)).not.toContain('token-1');

    net.getJson.mockClear();
    await fetchCandidates([queen], NOTHING_KEPT);

    expect(requested()).toEqual([TOPS]);
  });
});
