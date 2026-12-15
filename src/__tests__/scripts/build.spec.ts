import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AtlasFile, SoundFeatures } from '@models';

import type { Chosen, Rating } from '../../../scripts/atlas/atlas-build.model';
import { findArtists, findYears, merge, writeBatches } from '../../../scripts/atlas/build';

/** The network and the cache of the script, in memory: each test fills the cache, and reads what is written. */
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
const chosen = (mbid: string, artistMbid = 'a-dalla'): Chosen => ({
  mbid,
  title: `Song ${mbid}`,
  artist: `Artist ${artistMbid}`,
  artistMbid,
  area: 'Italy',
  year: 1986,
  lengthMs: 240_000,
  isrcs: [`ITB00${mbid}`],
  popularity: 50,
  families: ['songwriters'],
  styles: [],
  italian: true,
});

/** The whole cache of a run: two songs by two artists, each with a sound and words, the first rated. */
const fillCache = (): void => {
  net.files.set('chosen.json', [chosen('m1', 'a1'), chosen('m2', 'a2')]);
  net.files.set('sound.json', { m1: SOUND, m2: SOUND });
  net.files.set('lyrics.json', { m1: 'text', m2: 'text' });
  net.files.set('ratings.json', { m1: RATED });
  net.files.set('similar.json', { a1: ['a2'] });
  net.files.set('neighbours.json', { a1: [] });
  net.files.set('years.json', { m1: 1974 });
};

beforeEach(() => {
  net.files.clear();
  net.getJson.mockReset();
});

describe('Given the merge of the atlas', () => {
  it.each(['chosen.json', 'sound.json', 'lyrics.json', 'ratings.json', 'similar.json', 'years.json'])(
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

  it('Then the atlas takes the neighbours from the whole lists, the years from MusicBrainz, and the constant names it', () => {
    fillCache();

    merge();
    const [[atlasPath, text] = [], [constantPath, constant] = []] = net.writeText.mock.calls;
    const atlas = JSON.parse(text ?? '') as AtlasFile;

    expect(atlasPath).toMatch(new RegExp(`public/atlas/${atlas.version}\\.json$`));
    expect(constantPath).toMatch(/src\/app\/constants\/atlas-file\.constants\.ts$/);
    expect(constant).toContain(`export const ATLAS_URL = 'atlas/${atlas.version}.json';`);
    expect(atlas.artists.map(artist => [artist.id, artist.near])).toEqual([
      ['a1', [1]],
      ['a2', []],
    ]);
    expect(atlas.songs.map(row => [row.t, row.y, row.m])).toEqual([
      ['Song m1', 1974, RATED.v],
      ['Song m2', 1986, ''],
    ]);
  });
});

describe('Given the batches for the readers of the words', () => {
  it('Then they hold only the songs with a sound and words that no reader has rated yet', () => {
    fillCache();
    net.files.set('chosen.json', [chosen('m1'), chosen('m2'), chosen('m3'), chosen('m4')]);
    net.files.set('sound.json', { m1: SOUND, m2: SOUND, m3: SOUND, m4: null });
    net.files.set('lyrics.json', { m1: 'text', m2: 'text', m3: 'instrumental', m4: 'text' });

    writeBatches();

    expect(net.files.get(join('batches', '001.json'))).toEqual([
      { id: 'm2', title: 'Song m2', artist: 'Artist a-dalla', year: 1986, file: join('/cache', 'lyrics', 'm2.txt') },
    ]);
    expect(net.files.has(join('batches', '002.json'))).toBe(false);
  });

  it('Then before any reading every song with a sound and words is in them, fifty a batch', () => {
    const songs = Array.from({ length: 51 }, (_, index) => chosen(`m${index}`));
    net.files.set('chosen.json', songs);
    net.files.set('sound.json', Object.fromEntries(songs.map(song => [song.mbid, SOUND])));
    net.files.set('lyrics.json', Object.fromEntries(songs.map(song => [song.mbid, 'text'])));

    writeBatches();

    expect([
      (net.files.get(join('batches', '001.json')) as unknown[]).length,
      (net.files.get(join('batches', '002.json')) as unknown[]).length,
    ]).toEqual([50, 1]);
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

describe('Given the search of the famous artists', () => {
  it('Then without an answer of Wikidata it stops and writes nothing', async () => {
    expect.assertions(2);
    net.getJson.mockResolvedValue(null);

    await expect(findArtists()).rejects.toThrow('no artist');
    expect(net.files.has('artists.json')).toBe(false);
  });

  it('Then it keeps the artists found in the cache, for the fetch', async () => {
    expect.assertions(1);
    net.getJson.mockImplementation(url =>
      Promise.resolve(
        url.includes('wikidata')
          ? { results: { bindings: [{ mbid: { value: 'a1' } }] } }
          : [{ artist_mbid: 'a1', name: 'Mina', area: 'Italy', tag: { artist: [{ tag: 'pop', count: 4 }] } }],
      ),
    );

    await findArtists();

    expect(net.files.get('artists.json')).toEqual([
      { mbid: 'a1', name: 'Mina', italian: true, families: ['pop'], styles: [] },
    ]);
  });
});
