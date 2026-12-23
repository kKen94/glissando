import type { HttpRequest } from '@angular/common/http';
import { HttpTestingController, type TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LIKED_READ, SPOTIFY_API_URL } from '@constants';
import { SpotifyError } from '@models';
import { SpotifyApiService } from '@services';

import { clearStorage } from '../_dom';
import { TOKEN_URL, nextRequest, provideFakeSpotify, storeConnection } from '../_spotify';

const SEARCH = (request: HttpRequest<unknown>): boolean => request.url === `${SPOTIFY_API_URL}/search`;

const item = (artist: string, images: { url: string; width?: number | null }[] = []): object => ({
  uri: `spotify:track:${artist}`,
  external_urls: { spotify: `https://open.spotify.com/track/${artist}` },
  artists: [{ name: artist }],
  album: { images },
});

const connectedApi = (): SpotifyApiService => {
  storeConnection();
  TestBed.configureTestingModule({ providers: provideFakeSpotify() });
  return TestBed.inject(SpotifyApiService);
};

describe('Given the calls to Spotify', () => {
  afterEach(() => {
    vi.useRealTimers();
    TestBed.inject(HttpTestingController).verify();
    clearStorage();
  });

  describe('When a song of the atlas is looked up', () => {
    it('Then the search asks for that title by that artist, and takes the first result by the artist', async () => {
      expect.assertions(5);

      const found = connectedApi().findTrack('Say "Yes"', 'Elliott Smith');
      const search = await nextRequest(SEARCH);
      expect(search.request.params.get('q')).toBe('track:"Say Yes" artist:"Elliott Smith"');
      expect(search.request.params.get('type')).toBe('track');
      expect(search.request.params.get('limit')).toBe('5');
      expect(search.request.headers.get('Authorization')).toBe('Bearer access');
      search.flush({
        tracks: {
          items: [
            item('Someone Else'),
            item('Elliott Smith', [
              { url: 'big', width: 640 },
              { url: 'unknown', width: null },
              { url: 'tiny', width: 64 },
              { url: 'right', width: 300 },
            ]),
          ],
        },
      });

      expect(await found).toEqual({
        uri: 'spotify:track:Elliott Smith',
        url: 'https://open.spotify.com/track/Elliott Smith',
        cover: 'right',
      });
    });

    it('Then a title the exact search misses is searched again in plain words', async () => {
      expect.assertions(2);

      const found = connectedApi().findTrack('4/3/1943', 'Lucio Dalla');
      (await nextRequest(SEARCH)).flush({ tracks: { items: [] } });
      const plain = await nextRequest(SEARCH);
      expect(plain.request.params.get('q')).toBe('4/3/1943 Lucio Dalla');
      plain.flush({ tracks: { items: [item('Lucio Dalla & Francesco De Gregori', [{ url: 'only', width: null }])] } });

      expect((await found)?.cover).toBe('only');
    });

    it('Then a song Spotify has only by other artists is not found', async () => {
      expect.assertions(1);

      const found = connectedApi().findTrack('Black', 'Pearl Jam');
      (await nextRequest(SEARCH)).flush({});
      (await nextRequest(SEARCH)).flush({ tracks: { items: [item('Sevdaliza'), { uri: 'x' }] } });

      expect(await found).toBeNull();
    });

    it('Then the search has the characters people type, not the curly apostrophe of the open data', async () => {
      expect.assertions(1);

      const found = connectedApi().findTrack('L’anno che verrà', 'Lucio Dalla');
      const search = await nextRequest(SEARCH);
      expect(search.request.params.get('q')).toBe('track:"L\'anno che verrà" artist:"Lucio Dalla"');
      search.flush({ tracks: { items: [item('Lucio Dalla')] } });
      await found;
    });

    it('Then a song with its international code is searched by the code first, and its first result taken', async () => {
      expect.assertions(2);

      const found = connectedApi().findTrack('Albachiara', 'Vasco Rossi', 'ITB008470507');
      const byCode = await nextRequest(SEARCH);
      expect(byCode.request.params.get('q')).toBe('isrc:ITB008470507');
      // The code names one recording: its artist may be written another way, as here.
      byCode.flush({ tracks: { items: [item('Vasco')] } });

      expect((await found)?.uri).toBe('spotify:track:Vasco');
    });

    it('Then a code Spotify does not know falls back to the title, and a malformed code is not sent', async () => {
      expect.assertions(3);

      const api = connectedApi();
      const unknown = api.findTrack('Albachiara', 'Vasco Rossi', 'ITB008470507');
      (await nextRequest(SEARCH)).flush({ tracks: { items: [] } });
      const byTitle = await nextRequest(SEARCH);
      expect(byTitle.request.params.get('q')).toBe('track:"Albachiara" artist:"Vasco Rossi"');
      byTitle.flush({ tracks: { items: [item('Vasco Rossi')] } });
      expect((await unknown)?.uri).toBe('spotify:track:Vasco Rossi');

      const malformed = api.findTrack('Albachiara', 'Vasco Rossi', 'not a code');
      const first = await nextRequest(SEARCH);
      expect(first.request.params.get('q')).toBe('track:"Albachiara" artist:"Vasco Rossi"');
      first.flush({ tracks: { items: [item('Vasco Rossi')] } });
      await malformed;
    });

    it('Then a result without a link or a cover still counts', async () => {
      expect.assertions(1);

      const found = connectedApi().findTrack('Song', 'Artist');
      (await nextRequest(SEARCH)).flush({
        tracks: { items: [{ uri: 'spotify:track:1', artists: [{ name: 'Artist' }] }] },
      });

      expect(await found).toEqual({ uri: 'spotify:track:1', url: '', cover: undefined });
    });
  });

  describe('When a playlist is saved', () => {
    it('Then it is created private, and filled in batches of a hundred songs', async () => {
      expect.assertions(4);

      const uris = Array.from({ length: 150 }, (_, index) => `spotify:track:${index}`);
      const saved = connectedApi().savePlaylist('😢 → 😌', 'From sad to calm', uris);
      const create = await nextRequest(`${SPOTIFY_API_URL}/me/playlists`);
      expect(create.request.body).toEqual({ name: '😢 → 😌', description: 'From sad to calm', public: false });
      create.flush({ id: 'list 1', external_urls: { spotify: 'https://open.spotify.com/playlist/1' } });
      const first = await nextRequest(`${SPOTIFY_API_URL}/playlists/list%201/items`);
      expect(first.request.body).toEqual({ uris: uris.slice(0, 100) });
      first.flush({});
      const second = await nextRequest(`${SPOTIFY_API_URL}/playlists/list%201/items`);
      expect(second.request.body).toEqual({ uris: uris.slice(100) });
      second.flush({});

      expect(await saved).toEqual({ name: '😢 → 😌', url: 'https://open.spotify.com/playlist/1', count: 150 });
    });

    it('Then a playlist without a link still counts as saved', async () => {
      expect.assertions(1);

      const saved = connectedApi().savePlaylist('Name', '', []);
      (await nextRequest(`${SPOTIFY_API_URL}/me/playlists`)).flush({ id: '1' });

      expect(await saved).toEqual({ name: 'Name', url: '', count: 0 });
    });
  });

  describe('When Spotify refuses a request', () => {
    it('Then a refused token is refreshed once, and the request sent again', async () => {
      expect.assertions(2);

      const found = connectedApi().findTrack('Song', 'Artist');
      (await nextRequest(SEARCH)).flush('Expired', { status: 401, statusText: 'Unauthorized' });
      (await nextRequest(TOKEN_URL)).flush({ access_token: 'fresh', expires_in: 3600 });
      const again = await nextRequest(SEARCH);
      expect(again.request.headers.get('Authorization')).toBe('Bearer fresh');
      again.flush({ tracks: { items: [item('Artist')] } });

      expect((await found)?.uri).toBe('spotify:track:Artist');
    });

    it('Then a token refused twice means the account is no longer connected', async () => {
      expect.assertions(1);

      const found = connectedApi().findTrack('Song', 'Artist');
      (await nextRequest(SEARCH)).flush('Expired', { status: 401, statusText: 'Unauthorized' });
      (await nextRequest(TOKEN_URL)).flush({ access_token: 'fresh', expires_in: 3600 });
      (await nextRequest(SEARCH)).flush('Expired', { status: 401, statusText: 'Unauthorized' });

      await expect(found).rejects.toEqual(new SpotifyError('notConnected'));
    });

    it('Then a request to slow down is waited out, twice at most', async () => {
      expect.assertions(1);

      const api = connectedApi();
      vi.useFakeTimers();
      const found = api.findTrack('Song', 'Artist');
      const slowDown = { status: 429, statusText: 'Too Many Requests' };
      (await nextRequest(SEARCH)).flush(null, { ...slowDown, headers: { 'Retry-After': '2' } });
      await vi.advanceTimersByTimeAsync(2_000);
      (await nextRequest(SEARCH)).flush(null, { ...slowDown, headers: { 'Retry-After': 'soon' } });
      await vi.advanceTimersByTimeAsync(1_000);
      (await nextRequest(SEARCH)).flush(null, slowDown);

      await expect(found).rejects.toEqual(new SpotifyError('quota'));
    });

    it('Then a wait without its time takes a second, and the request goes through', async () => {
      expect.assertions(1);

      const api = connectedApi();
      vi.useFakeTimers();
      const found = api.findTrack('Song', 'Artist');
      (await nextRequest(SEARCH)).flush(null, { status: 429, statusText: 'Too Many Requests' });
      await vi.advanceTimersByTimeAsync(1_000);
      (await nextRequest(SEARCH)).flush({ tracks: { items: [item('Artist')] } });

      expect((await found)?.uri).toBe('spotify:track:Artist');
    });

    it.each([
      ['a wait longer than five seconds', null, { 'Retry-After': '30' }],
      ['the end of the quota', { error: { status: 429, reason: 'QUOTA_EXCEEDED' } }, {}],
      ['the end of the quota, said at the top', { reason: 'QUOTA_EXCEEDED' }, {}],
    ])('Then %s stops at once', async (_, body, headers) => {
      expect.assertions(1);

      const found = connectedApi().findTrack('Song', 'Artist');
      (await nextRequest(SEARCH)).flush(body, { status: 429, statusText: 'Too Many Requests', headers });

      await expect(found).rejects.toEqual(new SpotifyError('quota'));
    });

    it.each([
      [403, 'notAllowed'],
      [500, 'unavailable'],
    ] as const)('Then a %s says %s', async (status, reason) => {
      expect.assertions(1);

      const found = connectedApi().findTrack('Song', 'Artist');
      (await nextRequest(SEARCH)).flush('No', { status, statusText: 'Error' });

      await expect(found).rejects.toEqual(new SpotifyError(reason));
    });

    it('Then a request that never ends counts as unavailable', async () => {
      expect.assertions(1);

      const api = connectedApi();
      vi.useFakeTimers();
      const found = api.findTrack('Song', 'Artist');
      await nextRequest(SEARCH);
      // Catches the failure before the time passes, so it is never left without a handler.
      const failed = found.catch((error: unknown) => error);
      await vi.advanceTimersByTimeAsync(15_000);

      expect(await failed).toEqual(new SpotifyError('unavailable'));
    });

    it('Then without an account nothing is sent', async () => {
      expect.assertions(1);

      TestBed.configureTestingModule({ providers: provideFakeSpotify() });

      await expect(TestBed.inject(SpotifyApiService).findTrack('Song', 'Artist')).rejects.toEqual(
        new SpotifyError('notConnected'),
      );
    });
  });
  describe('When the most played are read', () => {
    const top =
      (kind: 'artists' | 'tracks') =>
      (request: HttpRequest<unknown>): boolean =>
        request.url === `${SPOTIFY_API_URL}/me/top/${kind}`;

    it('Then the artists of a period come with their genres, and one without a name is left out', async () => {
      expect.assertions(4);

      const read = connectedApi().topArtists('short_term');
      const request = await nextRequest(top('artists'));
      expect(request.request.params.get('time_range')).toBe('short_term');
      expect(request.request.params.get('limit')).toBe('50');
      expect(request.request.headers.get('Authorization')).toBe('Bearer access');
      request.flush({
        items: [
          { name: 'Lucio Dalla', genres: ['cantautori', 7] },
          { name: 'Radiohead' },
          { name: '' },
          { genres: ['rock'] },
        ],
      });

      expect(await read).toEqual([
        { name: 'Lucio Dalla', genres: ['cantautori'] },
        { name: 'Radiohead', genres: [] },
      ]);
    });

    it('Then the songs of a period come with their artists, and one without a title is left out', async () => {
      expect.assertions(2);

      const read = connectedApi().topTracks('long_term');
      const request = await nextRequest(top('tracks'));
      expect(request.request.params.get('time_range')).toBe('long_term');
      request.flush({
        items: [
          { name: 'Caruso', artists: [{ name: 'Lucio Dalla' }, { name: 5 }] },
          { name: 'Alone' },
          { artists: [{ name: 'Nobody' }] },
        ],
      });

      expect(await read).toEqual([
        { title: 'Caruso', artists: ['Lucio Dalla'] },
        { title: 'Alone', artists: [] },
      ]);
    });

    it('Then an answer without a list is a broken answer, not an empty one, and a refusal keeps its reason', async () => {
      expect.assertions(2);

      const api = connectedApi();
      const empty = api.topArtists('medium_term');
      (await nextRequest(top('artists'))).flush({});
      await expect(empty).rejects.toEqual(new SpotifyError('unavailable'));

      const refused = api.topTracks('medium_term');
      (await nextRequest(top('tracks'))).flush({ error: { status: 403 } }, { status: 403, statusText: 'Forbidden' });
      await expect(refused).rejects.toEqual(new SpotifyError('notAllowed'));
    });
  });

  describe('When the liked songs are read', () => {
    const LIKED = (request: HttpRequest<unknown>): boolean => request.url === `${SPOTIFY_API_URL}/me/tracks`;
    const page =
      (offset: number) =>
      (request: HttpRequest<unknown>): boolean =>
        LIKED(request) && request.params.get('offset') === String(offset);
    const song = (title: string, artist: string): object => ({ track: { name: title, artists: [{ name: artist }] } });

    /** Answers the pages after the first as they are asked, and returns the offsets asked and the most at once. */
    const answerPages = async (pages: number, total: number): Promise<{ offsets: number[]; most: number }> => {
      const http = TestBed.inject(HttpTestingController);
      const offsets: number[] = [];
      let most = 0;
      while (offsets.length < pages) {
        await vi.waitFor(() => {
          const asked = http.match(LIKED);
          if (asked.length === 0) {
            throw new Error('Not sent yet');
          }
          most = Math.max(most, asked.length);
          for (const request of asked) {
            offsets.push(Number(request.request.params.get('offset')));
            request.flush({ total, items: [] });
          }
        });
      }
      return { offsets, most };
    };

    it('Then the first page says how many there are, and the pages after it are read too', async () => {
      expect.assertions(3);

      const read = connectedApi().likedTracks();
      const first = await nextRequest(page(0));
      expect(first.request.params.get('limit')).toBe('50');
      first.flush({ total: 120, items: [song('Caruso', 'Lucio Dalla'), { track: null }, {}, { track: { name: '' } }] });
      (await nextRequest(page(50))).flush({ total: 120, items: [song('Creep', 'Radiohead')] });
      const last = await nextRequest(page(100));
      expect(last.request.headers.get('Authorization')).toBe('Bearer access');
      last.flush({ total: 120, items: [{ track: { name: 'Alone' } }] });

      expect(await read).toEqual([
        { title: 'Caruso', artists: ['Lucio Dalla'] },
        { title: 'Creep', artists: ['Radiohead'] },
        { title: 'Alone', artists: [] },
      ]);
    });

    it('Then a long library is read only up to the limit, a few pages at a time', async () => {
      expect.assertions(2);

      const read = connectedApi().likedTracks();
      (await nextRequest(page(0))).flush({ total: 5_000, items: [song('Caruso', 'Lucio Dalla')] });
      const pages = LIKED_READ.max / LIKED_READ.page - 1;
      const { offsets, most } = await answerPages(pages, 5_000);
      await read;

      expect(offsets.sort((a, b) => a - b)).toEqual(
        Array.from({ length: pages }, (_, index) => (index + 1) * LIKED_READ.page),
      );
      expect(most).toBeLessThanOrEqual(LIKED_READ.concurrency);
    });

    it('Then an answer that does not say how many there are is read as one page', async () => {
      expect.assertions(1);

      const read = connectedApi().likedTracks();
      (await nextRequest(page(0))).flush({ total: 'many', items: [song('Caruso', 'Lucio Dalla')] });

      expect(await read).toEqual([{ title: 'Caruso', artists: ['Lucio Dalla'] }]);
    });

    it('Then a page refused or without a list fails the reading, with its reason', async () => {
      expect.assertions(2);

      const api = connectedApi();
      const refused = api.likedTracks();
      (await nextRequest(page(0))).flush({ total: 60, items: [] });
      (await nextRequest(page(50))).flush({ error: { status: 403 } }, { status: 403, statusText: 'Forbidden' });
      await expect(refused).rejects.toEqual(new SpotifyError('notAllowed'));

      const broken = api.likedTracks();
      (await nextRequest(page(0))).flush({ total: 10 });
      await expect(broken).rejects.toEqual(new SpotifyError('unavailable'));
    });

    it('Then a reading ended stops its pages: the ones on their way are cancelled, and no other is asked', async () => {
      expect.assertions(3);

      const stop = new AbortController();
      const failed = connectedApi()
        .likedTracks(stop.signal)
        .catch((error: unknown) => error);
      const http = TestBed.inject(HttpTestingController);
      (await nextRequest(page(0))).flush({ total: 500, items: [] });
      let running: TestRequest[] = [];
      await vi.waitFor(() => {
        running = [...running, ...http.match(LIKED)];
        if (running.length < LIKED_READ.concurrency) {
          throw new Error('Not sent yet');
        }
      });

      stop.abort();

      expect(await failed).toEqual(new SpotifyError('unavailable'));
      expect(running.map(request => request.cancelled)).toEqual([true, true, true, true]);
      expect(http.match(LIKED)).toEqual([]);
    });

    it('Then a reading ended before a call sends nothing', async () => {
      expect.assertions(1);

      await expect(connectedApi().topTracks('short_term', AbortSignal.abort())).rejects.toEqual(
        new SpotifyError('unavailable'),
      );
    });
  });
});
