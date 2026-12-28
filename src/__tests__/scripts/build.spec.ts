import { join, relative } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ATLAS_FOLDER, ATLAS_PLAN } from '@constants';
import type { AtlasIndexFile, AtlasMapFile, AtlasPieceFile, SoundFeatures } from '@models';

import type { AtlasFiles, Chosen, Rating, SeedArtist } from '../../../scripts/atlas/atlas-build.model';
import {
  fetchAll,
  findArtists,
  findListeners,
  findWords,
  findYears,
  merge,
  writeBatches,
  writeMap,
} from '../../../scripts/atlas/build';
import { ROOT_DIR } from '../_paths';

/** The network and the cache of the script, in memory: each test fills the cache, and reads what is written. */
const net = vi.hoisted(() => {
  const files = new Map<string, unknown>();
  return {
    files,
    CACHE: '/cache',
    getJson: vi.fn<(url: string, gapMs: number) => Promise<unknown>>(),
    listenBrainzToken: (): string => 'token-1',
    readAtlas: vi.fn<() => AtlasFiles>(),
    readCache: <T>(name: string, fallback: T): T =>
      files.has(name) ? (structuredClone(files.get(name)) as T) : fallback,
    readText: vi.fn<(name: string) => string>(),
    writeCache: (name: string, value: unknown): void => {
      files.set(name, structuredClone(value));
    },
    writeText: vi.fn<(path: string, text: string) => void>(),
    say: vi.fn(),
  };
});

vi.mock('../../../scripts/atlas/net', () => net);

const SOUND: SoundFeatures = {
  valence: 0.2,
  energy: 0.3,
  danceability: 0.4,
  acousticness: 0.5,
  instrumentalness: 0,
  speechiness: 0.05,
  mode: 1,
};

const RATED: Rating = { v: '0000000404', c: 2, l: 'it' };

/** A chosen song by this artist, from the release year 1986. */
const chosen = (mbid: string, artistMbid = 'a-dalla', change: Partial<Chosen> = {}): Chosen => ({
  mbid,
  title: `Song ${mbid}`,
  artist: `Artist ${artistMbid}`,
  artistMbid,
  area: 'Italy',
  year: 1986,
  lengthMs: 240_000,
  isrcs: [`ITB00${mbid}`],
  listens: 50,
  listeners: 5,
  famous: false,
  families: ['songwriters'],
  styles: [],
  italian: true,
  ...change,
});

const seed = (mbid: string, listens: number): SeedArtist => ({
  mbid,
  name: `Name ${mbid}`,
  italian: true,
  families: ['pop'],
  styles: [],
  listens,
  rare: false,
});

/** The whole cache of a run: two songs by two artists, each with a sound and words, the first rated. */
const fillCache = (): void => {
  net.files.set('chosen.json', [chosen('m1', 'a1'), chosen('m2', 'a2')]);
  net.files.set('artists.json', [seed('a1', 20), seed('a2', 10)]);
  net.files.set('sound.json', { m1: SOUND, m2: SOUND });
  net.files.set('lyrics.json', { m1: 'text', m2: 'text' });
  net.files.set('ratings.json', { m1: RATED });
  net.files.set('similar.json', { a1: ['a2'] });
  net.files.set('years.json', { m1: 1974 });
};

/** The atlas the page uses now: these songs by 883, each with a sound and a reading. */
const published = (titles: readonly string[] = []): AtlasFiles => ({
  index: {
    version: 'v1',
    built: '2026-12-15',
    credits: '',
    genres: [{ f: ['pop'], s: [] }],
    artists: { n: ['883'], g: [0], p: [0] },
    pieces: [
      {
        n: titles.length,
        f: { pop: titles.length },
        s: {},
        d: { 1990: titles.length },
        l: { it: titles.length },
        best: true,
      },
    ],
  },
  pieces: [
    {
      artists: { a: [0], id: ['a-883'], near: [[]] },
      songs: {
        t: titles,
        a: titles.map(() => 0),
        w: titles.map(() => ''),
        y: titles.map(() => 1995),
        l: 'i'.repeat(titles.length),
        snd: 'MTZgAD1'.repeat(titles.length),
        m: '0040000000'.repeat(titles.length),
        c: '2'.repeat(titles.length),
        h: '9'.repeat(titles.length),
        i: titles.map(() => ''),
      },
    },
  ],
});

/** What a merge wrote: the paths, the index of the atlas, its only piece, the constant and what the installed app keeps. */
const written = (): {
  paths: string[];
  index: AtlasIndexFile;
  piece: AtlasPieceFile;
  constant: string;
  kept: string;
} => {
  const [index = '', piece = '', constant = '', kept = ''] = net.writeText.mock.calls.map(([, text]) => text);
  return {
    paths: net.writeText.mock.calls.map(([path]) => path),
    index: JSON.parse(index) as AtlasIndexFile,
    piece: JSON.parse(piece) as AtlasPieceFile,
    constant,
    kept,
  };
};

beforeEach(() => {
  net.files.clear();
  net.getJson.mockReset();
  net.writeText.mockReset();
  net.readText.mockReset().mockReturnValue('');
  net.readAtlas.mockReset().mockReturnValue(published());
});

describe('Given the merge of the atlas', () => {
  it.each(['chosen.json', 'artists.json', 'sound.json', 'lyrics.json', 'ratings.json', 'similar.json', 'years.json'])(
    'Then without %s in the cache it stops, naming the file, and writes nothing',
    name => {
      fillCache();
      net.files.delete(name);

      expect(() => merge()).toThrow(`${join('/cache', name)} is missing`);
      expect(net.writeText).not.toHaveBeenCalled();
    },
  );

  it('Then an atlas with no songs is not written', () => {
    fillCache();
    net.files.set('sound.json', { m1: null, m2: null });

    expect(() => merge()).toThrow('The atlas would have no songs');
    expect(net.writeText).not.toHaveBeenCalled();
  });

  it('Then the index and the pieces go in a folder named by their content, for the page and for the installed app', () => {
    fillCache();

    merge();
    const { paths, index, piece, constant, kept } = written();

    expect(index.version).toMatch(/^[0-9a-f]{12}$/);
    expect(paths.map(path => relative(ROOT_DIR, path))).toEqual([
      `public/atlas/${index.version}/index.json`,
      `public/atlas/${index.version}/0.json`,
      'src/app/constants/atlas-file.constants.ts',
      'ngsw-config.json',
    ]);
    expect(constant).toContain(`export const ATLAS_FOLDER = 'atlas/${index.version}';`);
    expect(kept.match(/\/atlas\/[^"]+/g)).toEqual([`/atlas/${index.version}/*.json`]);
    expect(index.artists.n).toEqual(['Name a1', 'Name a2']);
    expect(piece.artists.near).toEqual([[1], []]);
    expect([piece.songs.t, piece.songs.y, piece.songs.m]).toEqual([
      ['Song m1', 'Song m2'],
      [1974, 1986],
      `${RATED.v}----------`,
    ]);
  });

  it('Then the genres of an artist are the ones a reader told, and one the reader leaves out brings no song', () => {
    fillCache();
    net.files.set('artist-genres.json', {
      a1: { families: ['jazz'], styles: ['vocalJazz'], c: 2 },
      a2: { families: ['rock'], styles: [], c: 1, out: true },
    });

    merge();
    const { index, piece } = written();

    expect(index.artists.n).toEqual(['Name a1']);
    expect(index.genres).toEqual([{ f: ['jazz'], s: ['vocalJazz'] }]);
    expect(piece.songs.t).toEqual(['Song m1']);
  });

  it('Then the words of a song, when they were found, tell its language', () => {
    fillCache();
    net.files.set('chosen.json', [chosen('m1', 'a1'), chosen('m2', 'a1')]);
    net.readText.mockImplementation(name =>
      name === join('lyrics', 'm1.txt')
        ? 'When I come home at night I never know what to say, but then I think of you and it all gets lighter'
        : '',
    );

    merge();

    // The reader said Italian of the first; the second takes the language of its artist's country.
    expect(written().piece.songs.l).toBe('ei');
  });
});

describe('Given an atlas the page already uses', () => {
  const kept = 'kept:a-883:glianni';

  it('Then a new build starts from its songs, and asks for the sound of the others only', async () => {
    expect.assertions(2);
    net.readAtlas.mockReturnValue(published(['Gli anni']));
    net.files.set('artists.json', [{ ...seed('a-883', 900), name: '883' }]);
    // Among the artist's most listened recordings there is the same song, and another one.
    const details = (title: string): unknown => ({
      artist: { name: '883', artists: [{ artist_mbid: 'a-883', name: '883', area: 'Italy' }] },
      recording: { name: title, length: 240_000, isrcs: [`IT-${title}`] },
    });
    const top = (recording_mbid: string, recording_name: string): unknown => ({
      recording_mbid,
      recording_name,
      artist_mbids: ['a-883'],
      length: 240_000,
      total_listen_count: 5000,
    });
    net.getJson.mockImplementation(url =>
      Promise.resolve(
        url.includes('wikidata')
          ? { results: { bindings: [] } }
          : url.includes('/popularity/')
            ? [top('r1', 'Gli anni'), top('r2', 'Come mai')]
            : url.includes('/metadata/recording/')
              ? { r1: details('Gli anni'), r2: details('Come mai') }
              : null,
      ),
    );

    await fetchAll();

    expect(
      (net.files.get('chosen.json') as Chosen[]).map(({ mbid, isrcs, listens }) => [mbid, isrcs, listens]).sort(),
    ).toEqual([
      [kept, ['IT-Gli anni'], 5000],
      ['r2', ['IT-Come mai'], 5000],
    ]);
    expect(
      net.getJson.mock.calls
        .map(([url]) => decodeURIComponent(url))
        .filter(url => url.includes('reccobeats') && url.includes('Gli anni')),
    ).toEqual([]);
  });

  it('Then the merge keeps its songs with their sound and reading, unless a reader said something new', () => {
    fillCache();
    net.readAtlas.mockReturnValue(published(['Gli anni', 'Come mai']));
    net.files.set('chosen.json', [
      chosen(kept, 'a-883', { year: 1995, listens: 9 }),
      chosen('kept:a-883:comemai', 'a-883', { year: 1993, listens: 8 }),
    ]);
    net.files.set('ratings.json', { [kept]: RATED });

    merge();
    const { index, piece } = written();

    expect(index.artists.n).toEqual(['883']);
    expect([piece.songs.t, piece.songs.y, piece.songs.m]).toEqual([
      [`Song ${kept}`, 'Song kept:a-883:comemai'],
      [1995, 1993],
      `${RATED.v}0040000000`,
    ]);
    expect(piece.songs.snd).toBe('MTZgAD1MTZgAD1');
  });

  it('Then the years are asked for the new songs only', async () => {
    expect.assertions(1);
    fillCache();
    net.readAtlas.mockReturnValue(published(['Gli anni']));
    net.files.set('chosen.json', [chosen(kept, 'a-883'), chosen('m9')]);
    net.getJson.mockResolvedValue({ recordings: [] });

    await findYears();

    expect(net.getJson.mock.calls.map(([url]) => decodeURIComponent(url)).join()).not.toContain('kept');
  });
});

describe('Given the words of the new songs', () => {
  it('Then they are asked for the songs with a sound, the most listened first', async () => {
    expect.assertions(1);
    fillCache();
    net.files.delete('lyrics.json');
    net.files.set('chosen.json', [chosen('m1'), chosen('m2', 'a2', { listens: 900 }), chosen('m3')]);
    net.files.set('sound.json', { m1: SOUND, m2: SOUND, m3: null });
    net.getJson.mockResolvedValue({ instrumental: true });

    await findWords();

    expect(net.getJson.mock.calls.map(([url]) => /track_name=([^&]*)/.exec(decodeURIComponent(url))?.[1])).toEqual([
      'Song m2',
      'Song m1',
    ]);
  });
});

describe('Given the batches for the readers', () => {
  it('Then they hold a line for each song with a sound that no reader has rated yet, and the id of each key', () => {
    fillCache();
    net.files.set('artists.json', []);
    net.files.set('chosen.json', [chosen('m1'), chosen('m2'), chosen('m3')]);
    net.files.set('sound.json', { m1: SOUND, m2: SOUND, m3: null });

    writeBatches();

    expect(net.writeText.mock.calls).toEqual([
      [
        join('/cache', 'batches', '001-1.txt'),
        'n00001 | Song m2 | Artist a-dalla | songwriters | 20 30 40 50 0 5 major\n',
      ],
    ]);
    expect(net.files.get(join('batches', 'keys.json'))).toEqual({ n00001: 'm2' });
  });

  it('Then they hold a line for each Italian artist whose genres no reader has told, and the id of each key', () => {
    fillCache();
    net.files.set('artists.json', [seed('a1', 20), seed('a2', 10), { ...seed('us1', 900), italian: false }]);
    net.files.set('artist-genres.json', { a2: { families: ['pop'], styles: [], c: 2 } });

    writeBatches();

    expect(net.writeText.mock.calls.at(-1)).toEqual([
      join('/cache', 'batches', 'artists-1.txt'),
      'a0001 | Name a1 | Song m1\n',
    ]);
    expect(net.files.get(join('batches', 'artist-keys.json'))).toEqual({ a0001: 'a1' });
  });

  it('Then each reader has so many songs, in files it can read whole', () => {
    const { songs: size, file } = ATLAS_PLAN.readers;
    const songs = Array.from({ length: size + 1 }, (_, index) => chosen(`m${index}`));
    net.files.set('artists.json', []);
    net.files.set('chosen.json', songs);
    net.files.set('sound.json', Object.fromEntries(songs.map(song => [song.mbid, SOUND])));

    writeBatches();
    const parts = net.writeText.mock.calls.map(([path, text]) => [path.slice(-9), text.trimEnd().split('\n').length]);

    expect(parts).toEqual([
      ...Array.from({ length: size / file }, (_, index) => [`001-${index + 1}.txt`, file]),
      ['002-1.txt', 1],
    ]);
  });

  it('Then without the chosen songs it stops and writes nothing', () => {
    expect(() => writeBatches()).toThrow(`${join('/cache', 'chosen.json')} is missing`);
    expect(net.files.size).toBe(0);
  });
});

describe('Given the dating of the chosen songs', () => {
  it('Then without the chosen songs it stops and asks nothing', async () => {
    expect.assertions(2);

    await expect(findYears()).rejects.toThrow(`${join('/cache', 'chosen.json')} is missing`);
    expect(net.getJson).not.toHaveBeenCalled();
  });

  it('Then it dates the chosen songs and keeps the years in the cache', async () => {
    expect.assertions(1);
    net.files.set('chosen.json', [chosen('m1'), chosen('m2')]);
    net.getJson.mockResolvedValue({ recordings: [{ id: 'm1', 'first-release-date': '1968-11-22' }] });

    await findYears();

    expect(net.files.get('years.json')).toEqual({ m1: 1968, m2: null });
  });
});

describe('Given the search of the artists', () => {
  it('Then without an answer of Wikidata it stops and writes nothing', async () => {
    expect.assertions(2);
    net.getJson.mockResolvedValue(null);

    await expect(findArtists()).rejects.toThrow('no Italian artist');
    expect(net.files.has('artists.json')).toBe(false);
  });

  it('Then with no artist people listen to it stops and writes nothing', async () => {
    expect.assertions(2);
    net.getJson.mockImplementation(url =>
      Promise.resolve(url.includes('wikidata') ? { results: { bindings: [{ mbid: { value: 'a1' } }] } } : []),
    );

    await expect(findArtists()).rejects.toThrow('no artist');
    expect(net.files.has('artists.json')).toBe(false);
  });

  it('Then it keeps the artists found in the cache, for the fetch', async () => {
    expect.assertions(1);
    net.getJson.mockImplementation(url =>
      Promise.resolve(
        url.includes('wikidata')
          ? { results: { bindings: /P106|P86/.test(url) ? [] : [{ mbid: { value: 'a1' } }] } }
          : url.includes('/popularity/')
            ? [{ artist_mbid: 'a1', total_listen_count: 7000 }]
            : url.includes('/metadata/artist/')
              ? [{ artist_mbid: 'a1', name: 'Mina', area: 'Italy', tag: { artist: [{ tag: 'pop', count: 4 }] } }]
              : null,
      ),
    );

    await findArtists();

    expect(net.files.get('artists.json')).toEqual([
      { mbid: 'a1', name: 'Mina', italian: true, families: ['pop'], styles: [], listens: 7000, rare: false },
    ]);
  });
});

describe('Given the map of the artists', () => {
  it('Then the people who play the artists of the atlas in use are looked for, and kept in the cache', async () => {
    expect.assertions(1);
    net.readAtlas.mockReturnValue(published(['Gli anni']));
    net.getJson.mockResolvedValue(null);

    await findListeners();

    expect(net.files.get('listeners.json')).toEqual({ asked: ['a-883'], people: [] });
  });

  it('Then it goes next to that atlas, with the numbers of each of its artists', () => {
    net.readAtlas.mockReturnValue(published(['Gli anni']));
    net.files.set('listeners.json', { asked: ['a-883'], people: [{ u: '1', a: ['a-883'] }] });
    net.files.set('similar.json', {});

    writeMap();
    const [path, text] = net.writeText.mock.calls[0] as [string, string];
    const map = JSON.parse(text) as AtlasMapFile;

    expect(path.endsWith(join('public', ATLAS_FOLDER, 'map.json'))).toBe(true);
    expect([map.d, map.v.length]).toEqual([ATLAS_PLAN.map.numbers, ATLAS_PLAN.map.numbers]);
    expect(net.writeText).toHaveBeenCalledTimes(1);
  });

  it.each(['listeners.json', 'similar.json'])('Then without %s in the cache it stops and writes nothing', name => {
    net.readAtlas.mockReturnValue(published(['Gli anni']));
    net.files.set('listeners.json', { asked: [], people: [] });
    net.files.set('similar.json', {});
    net.files.delete(name);

    expect(() => writeMap()).toThrow(`${join('/cache', name)} is missing`);
    expect(net.writeText).not.toHaveBeenCalled();
  });
});
