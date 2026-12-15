import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ATLAS_URL } from '@constants';
import type { AtlasFile, AtlasFileSong } from '@models';
import { AtlasService, LanguageService } from '@services';

import { clearStorage } from '../_dom';
import { provideTestTranslations } from '../_translations';

const SONG: AtlasFileSong = {
  t: 'Gli anni',
  a: 0,
  y: 1995,
  l: 'it',
  f: ['pop'],
  s: [],
  snd: [20, 86, 60, 10, 0, 4, 1],
  m: '0060000000',
  c: 2,
  i: 'ITB009500001',
};

const FILE: AtlasFile = {
  version: 'test',
  built: '2026-12-15',
  credits: 'ListenBrainz, MusicBrainz, ReccoBeats',
  artists: [
    { n: '883', id: 'mbid-883', near: [1, 9] },
    { n: 'Max Pezzali', id: 'mbid-max', near: [0] },
  ],
  songs: [SONG],
};

describe('Given the atlas of songs', () => {
  let atlas: AtlasService;
  let http: HttpTestingController;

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

  it('Then it has no songs until a screen asks for it, and every screen that asks shares one download', async () => {
    expect.assertions(3);

    expect(atlas.songs()).toEqual([]);
    const first = atlas.ready();
    const second = atlas.ready();
    http.expectOne(ATLAS_URL).flush(FILE);
    await Promise.all([first, second]);

    expect(atlas.songs().map(song => [song.title, song.artist])).toEqual([['Gli anni', '883']]);
    await atlas.ready();
    expect(atlas.songs()).toHaveLength(1);
  });

  it('Then the mood of words in Italian is trusted more when the page is in Italian', async () => {
    expect.assertions(2);

    const loading = atlas.ready();
    http.expectOne(ATLAS_URL).flush(FILE);
    await loading;
    const english = atlas.songs()[0]?.confidence ?? 0;
    await TestBed.inject(LanguageService).choose('it');

    expect(atlas.songs()[0]?.confidence).toBe(1);
    expect(english).toBeLessThan(1);
  });

  it('Then a failed download is tried once more, and a second failure is forgotten so the next ask tries again', async () => {
    expect.assertions(2);

    const failing = atlas.ready();
    http.expectOne(ATLAS_URL).flush('', { status: 503, statusText: 'Unavailable' });
    http.expectOne(ATLAS_URL).flush('', { status: 503, statusText: 'Unavailable' });
    await expect(failing).rejects.toBeDefined();

    const again = atlas.ready();
    http.expectOne(ATLAS_URL).flush(FILE);
    await again;
    expect(atlas.songs()).toHaveLength(1);
  });

  it('Then an artist of the atlas has its id however it is typed, and its neighbours by name', async () => {
    expect.assertions(5);

    expect([atlas.artistIdOf('883'), atlas.nearOf(['883'])]).toEqual([undefined, new Set()]);
    const loading = atlas.ready();
    http.expectOne(ATLAS_URL).flush(FILE);
    await loading;

    expect(atlas.artistIdOf('max  PEZZALI')).toBe('mbid-max');
    expect(atlas.artistIdOf('Nobody')).toBeUndefined();
    // A neighbour the file does not have is left out.
    expect(atlas.nearOf(['883', 'nobody'])).toEqual(new Set(['maxpezzali']));
    expect(atlas.nearOf([])).toEqual(new Set());
  });
});
