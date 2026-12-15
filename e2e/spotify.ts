import type { Page, Route } from '@playwright/test';

import type { SpotifyFake } from './models/spotify-fake.model';

/** A Client ID as Spotify gives them. */
export const CLIENT_ID = '0123456789abcdef0123456789abcdef';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};

/** A cover that needs no network: a colored square. */
const COVER = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="#3d7be0"/></svg>',
)}`;

const json = async (route: Route, body: unknown): Promise<void> =>
  route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });

/** The artist a search asks for, from `track:"…" artist:"…"` or the plain words after the title. */
const artistOf = (query: string): string => /artist:"([^"]*)"/.exec(query)?.[1] ?? query;

const ACCOUNTS = 'https://accounts.spotify.com';
const API = 'https://api.spotify.com';

/** Matches one address exactly, read from the parsed URL: its query never decides the match. */
const at =
  (origin: string, path: string) =>
  (url: URL): boolean =>
    url.origin === origin && url.pathname === path;

/**
 * Stands in for Spotify: the sign-in page sends the person back at once with a code and every permission, and the Web
 * API knows every song, says the person plays Radiohead and Pearl Jam most and likes one song of Radiohead, saves every
 * playlist and counts what it was sent. Nothing reaches the real Spotify.
 *
 * @param page The page.
 * @returns What it was asked.
 */
export const fakeSpotify = async (page: Page): Promise<SpotifyFake> => {
  const fake = {
    saved: [] as string[][],
    hits: { authorize: 0, token: 0, me: 0, topArtists: 0, topTracks: 0, liked: 0, search: 0, create: 0 },
    unexpected: [] as string[],
  };
  await page.route(at(ACCOUNTS, '/authorize'), async route => {
    fake.hits.authorize += 1;
    const asked = new URL(route.request().url());
    const back = new URL(asked.searchParams.get('redirect_uri') ?? '');
    back.searchParams.set('code', 'one-time-code');
    back.searchParams.set('state', asked.searchParams.get('state') ?? '');
    await route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><script>location.replace(${JSON.stringify(back.href)})</script>`,
    });
  });
  await page.route(at(ACCOUNTS, '/api/token'), async route => {
    fake.hits.token += 1;
    await json(route, {
      access_token: 'access',
      refresh_token: 'refresh',
      expires_in: 3600,
      scope: 'playlist-modify-private user-top-read user-library-read',
    });
  });
  await page.route(
    url => url.origin === API,
    async route => {
      const request = route.request();
      const url = new URL(request.url());
      const call = `${request.method()} ${url.pathname}`;
      if (request.method() === 'OPTIONS') {
        await route.fulfill({ status: 204, headers: CORS });
      } else if (call === 'GET /v1/me') {
        fake.hits.me += 1;
        await json(route, { display_name: 'Ada' });
      } else if (call === 'GET /v1/me/top/artists') {
        fake.hits.topArtists += 1;
        await json(route, {
          items: [
            { name: 'Radiohead', genres: ['art rock', 'alternative rock'] },
            { name: 'Pearl Jam', genres: ['grunge'] },
          ],
        });
      } else if (call === 'GET /v1/me/top/tracks') {
        fake.hits.topTracks += 1;
        await json(route, { items: [{ name: 'Creep', artists: [{ name: 'Radiohead' }] }] });
      } else if (call === 'GET /v1/me/tracks') {
        fake.hits.liked += 1;
        await json(route, { total: 1, items: [{ track: { name: 'Karma Police', artists: [{ name: 'Radiohead' }] } }] });
      } else if (call === 'GET /v1/search') {
        fake.hits.search += 1;
        const artist = artistOf(url.searchParams.get('q') ?? '');
        const id = encodeURIComponent(url.searchParams.get('q') ?? '');
        await json(route, {
          tracks: {
            items: [
              {
                uri: `spotify:track:${id}`,
                external_urls: { spotify: `https://open.spotify.com/track/${id}` },
                artists: [{ name: artist }],
                album: { images: [{ url: COVER, width: 300 }] },
              },
            ],
          },
        });
      } else if (call === 'POST /v1/me/playlists') {
        fake.hits.create += 1;
        await json(route, { id: 'p1', external_urls: { spotify: 'https://open.spotify.com/playlist/p1' } });
      } else if (call === 'POST /v1/playlists/p1/items') {
        fake.saved.push((request.postDataJSON() as { uris: string[] }).uris);
        await json(route, { snapshot_id: 's1' });
      } else {
        fake.unexpected.push(call);
        await route.fulfill({ status: 501, headers: CORS, contentType: 'application/json', body: '{}' });
      }
    },
  );
  return fake;
};
