import type { ConnectFailure } from '@models';

/** Where a person creates their key: Spotify's dashboard for developers. */
export const SPOTIFY_DASHBOARD_URL = 'https://developer.spotify.com/dashboard';

/** Where a person removes an app's access to their Spotify account. */
export const SPOTIFY_APPS_URL = 'https://www.spotify.com/account/apps/';

/** Spotify's sign-in: the authorization page and the token endpoint. */
export const SPOTIFY_ACCOUNTS_URL = 'https://accounts.spotify.com';

/** Spotify's Web API. */
export const SPOTIFY_API_URL = 'https://api.spotify.com/v1';

/** Where a song or a playlist opens: the Spotify web player, which hands over to the app when it is installed. */
export const SPOTIFY_OPEN_URL = 'https://open.spotify.com';

/**
 * The permissions the reading of a person's listening needs: to read the artists and songs they play most, and the songs
 * they saved with the heart, their Liked Songs. Without all of them, the page asks again.
 */
export const LISTENING_SCOPES = ['user-top-read', 'user-library-read'] as const;

/**
 * The permissions the page asks for: to create private playlists, and to read the artists and songs a person plays
 * most and the songs they like, which choose genres and songs for them in this browser only (ADR 0006). Searching the
 * catalog needs none.
 */
export const SPOTIFY_SCOPES = ['playlist-modify-private', ...LISTENING_SCOPES] as const;

/** The values a person copies into Spotify's "Create app" form; the description is translated. */
export const SPOTIFY_APP_NAME = 'Glissando';

/** A Spotify Client ID: 32 hexadecimal characters. */
export const CLIENT_ID_PATTERN = /^[0-9a-f]{32}$/i;

/** The part of a shared link that carries a Client ID: `…/glissando/#key=<client id>`. */
export const SHARED_KEY_PARAMETER = 'key';

/** How many results a search asks for: the first one whose artist matches wins. */
export const SEARCH_RESULTS = 5;

/** How many searches run at once, to stay under Spotify's rate limit. */
export const SEARCH_CONCURRENCY = 3;

/**
 * The most songs a look-up puts in the place of those Spotify does not have, each looked up in turn: past them, a song
 * stays in the list and says so. A person's key has a quota, and a list where so many are missing has another problem.
 */
export const MISSING_SWAPS = 10;

/** How long a request to Spotify may take before it counts as failed. */
export const SPOTIFY_TIMEOUT_MS = 15_000;

/** How long before its expiry an access token is refreshed, so it never expires during a request. */
export const TOKEN_MARGIN_MS = 60_000;

/** The longest wait the page accepts from a `Retry-After`, and how many times it waits before giving up. */
export const RETRY_LIMIT = { waitMs: 5_000, attempts: 2 } as const;

/** The cover is shown at 44 px: 88 px stays sharp on a retina screen. */
export const COVER_MIN_WIDTH = 88;

/** A playlist takes at most 100 songs per request. */
export const ADD_BATCH = 100;

/** What each failure tells the person, as a translation key. */
export const CONNECT_REASONS: Readonly<Record<ConnectFailure, string>> = {
  denied: 'connect.denied',
  notAllowed: 'connect.notAllowed',
  badKey: 'connect.badKey',
  expired: 'connect.expired',
  unavailable: 'connect.unavailable',
};
