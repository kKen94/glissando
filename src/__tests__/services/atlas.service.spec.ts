import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ATLAS_FOLDER } from '@constants';
import type { AtlasWanted } from '@models';
import { AtlasService } from '@services';

import { FIRST_PIECE, INDEX, MAP, SECOND_PIECE } from '../_atlas-file';
import { clearStorage } from '../_dom';
import { provideTestTranslations } from '../_translations';

const ALL: AtlasWanted = { genres: {}, decades: [], lyrics: [], artists: [], played: new Map(), seed: 1 };
const FAILURE = { status: 503, statusText: 'Unavailable' } as const;

describe('Given the atlas of songs', () => {
  let atlas: AtlasService;
  let http: HttpTestingController;

  /** Answers a file of the atlas, once the page asks for it. */
  const answer = async (name: string, body: object): Promise<void> => {
    const request = await vi.waitFor(() => http.expectOne(`${ATLAS_FOLDER}/${name}.json`));
    request.flush(body);
  };

  /** Fails a file of the atlas, once the page asks for it: it is asked twice. */
  const fail = async (name: string): Promise<void> => {
    const request = await vi.waitFor(() => http.expectOne(`${ATLAS_FOLDER}/${name}.json`));
    request.flush('', FAILURE);
    http.expectOne(`${ATLAS_FOLDER}/${name}.json`).flush('', FAILURE);
  };

  /** How a download ends: watched from the start, so a failure never finds nobody waiting for it. */
  const outcomeOf = (asked: Promise<unknown>): Promise<string> =>
    asked.then(
      () => 'loaded',
      (error: unknown) => (error instanceof Error ? error.message : 'failed'),
    );

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTestTranslations()],
    });
    atlas = TestBed.inject(AtlasService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    clearStorage();
  });

  it('Then every screen that asks for it shares one download of its index', async () => {
    expect.assertions(2);

    const first = atlas.ready();
    const second = atlas.ready();
    await answer('index', INDEX);

    expect(await first).toBe(await second);
    await atlas.ready();
    expect((await first).version).toBe('test');
  });

  it('Then a failed download is tried once more, and a second failure is forgotten so the next ask tries again', async () => {
    expect.assertions(2);

    const first = outcomeOf(atlas.ready());
    await fail('index');
    expect(await first).toBe('failed');

    const again = atlas.ready();
    await answer('index', INDEX);
    expect((await again).version).toBe('test');
  });

  it('Then a playlist gets the songs of the pieces it wants, each downloaded once', async () => {
    expect.assertions(3);

    const rock = atlas.load({ ...ALL, genres: { rock: 'all' }, lyrics: ['en'] });
    await answer('index', INDEX);
    await answer('1', SECOND_PIECE);
    expect((await rock).songs.map(song => song.title)).toEqual(['Innuendo']);

    const all = atlas.load(ALL);
    await answer('0', FIRST_PIECE);
    const titles = (await all).songs.map(song => song.title);
    expect(titles.sort()).toEqual(['Due anime', 'Gli anni', 'Innuendo', 'Tema']);
    expect((await atlas.load(ALL)).songs).toHaveLength(4);
  });

  it('Then a piece that does not download is left out, which the playlist knows, and asked again by the next one', async () => {
    expect.assertions(4);

    const first = atlas.load(ALL);
    await answer('index', INDEX);
    await Promise.all([fail('0'), answer('1', SECOND_PIECE)]);
    expect((await first).songs.map(song => song.title)).toEqual(['Innuendo']);
    expect((await first).came).toBe('some');

    const second = atlas.load(ALL);
    await answer('0', FIRST_PIECE);
    expect((await second).songs).toHaveLength(4);
    expect((await second).came).toBe('all');
  });

  it('Then with no piece at all the playlist knows the atlas did not come', async () => {
    expect.assertions(1);

    const loading = outcomeOf(atlas.load({ ...ALL, genres: { rock: 'all' }, lyrics: ['en'] }));
    await answer('index', INDEX);
    await fail('1');
    expect(await loading).toBe('No piece of the atlas came.');
  });

  it('Then an artist of the atlas has its id however it is typed, from the piece with its songs', async () => {
    expect.assertions(3);

    const max = atlas.artistIdOf('max  PEZZALI');
    await answer('index', INDEX);
    await answer('0', FIRST_PIECE);

    expect(await max).toBe('mbid-max');
    expect(await atlas.artistIdOf('Nobody')).toBeUndefined();
    // Two artists have this name: the most listened one is meant.
    const queen = atlas.artistIdOf('Queen');
    await answer('1', SECOND_PIECE);
    expect(await queen).toBe('mbid-queen');
  });

  it('Then the families of an artist are known by name, as soon as the index is', async () => {
    expect.assertions(4);

    expect(atlas.familiesOf('883')).toEqual([]);
    const loading = atlas.ready();
    await answer('index', INDEX);
    await loading;

    expect(atlas.familiesOf('Max Pezzali')).toEqual(['pop']);
    expect(atlas.familiesOf('Queen')).toEqual(['rock', 'pop']);
    expect(atlas.familiesOf('Nobody')).toEqual([]);
  });

  it('Then with some artists of the person, the map tells how close the others are, and it is downloaded once', async () => {
    expect.assertions(4);

    const first = atlas.load({ ...ALL, played: new Map([['883', 3]]) });
    await answer('index', INDEX);
    await answer('map', MAP);
    await Promise.all([answer('0', FIRST_PIECE), answer('1', SECOND_PIECE)]);
    const { close } = await first;
    const closest = [...close].sort(([, a], [, b]) => b - a).map(([id]) => id);

    expect(closest.slice(0, 2)).toEqual(['mbid-883', 'mbid-max']);
    expect(close.get('mbid-883')).toBe(1);
    // Typed by hand, whatever they play: the only other artist of its language comes next.
    const typed = await atlas.load({ ...ALL, artists: ['VERDENA'] });
    expect(
      [...typed.close]
        .filter(([, value]) => value > 0)
        .sort(([, a], [, b]) => b - a)
        .map(([id]) => id),
    ).toEqual(['mbid-verdena', 'mbid-queen']);
    // An atlas with none of theirs says nothing of the others.
    expect((await atlas.load({ ...ALL, artists: ['Nobody'] })).close.size).toBe(0);
  });

  it('Then a map that does not download leaves the songs as they are, and is asked again next time', async () => {
    expect.assertions(2);

    const wanted = { ...ALL, played: new Map([['883', 3]]) };
    const first = atlas.load(wanted);
    await answer('index', INDEX);
    await fail('map');
    await Promise.all([answer('0', FIRST_PIECE), answer('1', SECOND_PIECE)]);
    const loaded = await first;
    expect([loaded.songs.length, loaded.came, loaded.close.size]).toEqual([4, 'all', 0]);

    const second = atlas.load(wanted);
    await answer('map', MAP);
    expect((await second).close.size).toBeGreaterThan(0);
  });
});
