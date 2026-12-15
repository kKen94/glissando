import { webcrypto } from 'node:crypto';
import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LANGUAGE_STORAGE_KEY, SCREENS, STORAGE_KEYS } from '@constants';
import { SpotifyError } from '@models';
import { SpotifyAuthService, SpotifyKeyService } from '@services';

import { clearStorage } from '../_dom';
import {
  CLIENT_ID,
  FakeBrowser,
  PROFILE_URL,
  ROOT,
  TOKEN_URL,
  nextRequest,
  provideFakeSpotify,
  storeConnection,
} from '../_spotify';

const base64url = (bytes: Uint8Array): string => Buffer.from(bytes).toString('base64url');

const authAt = (href = ROOT): { auth: SpotifyAuthService; browser: FakeBrowser } => {
  const browser = new FakeBrowser(href);
  TestBed.configureTestingModule({ providers: provideFakeSpotify(browser) });
  return { auth: TestBed.inject(SpotifyAuthService), browser };
};

/** The sign-in the page left for, and Spotify's answer in the address, as the page finds them when it opens again. */
const comeBack = (answer: string, pending: unknown = undefined): SpotifyAuthService => {
  localStorage.setItem(STORAGE_KEYS.key, JSON.stringify({ clientId: CLIENT_ID, shared: false }));
  sessionStorage.setItem(
    STORAGE_KEYS.signIn,
    JSON.stringify(pending ?? { clientId: CLIENT_ID, verifier: 'verifier', state: 'state', returnTo: SCREENS.genres }),
  );
  const { auth } = authAt(`${ROOT}?${answer}`);
  auth.takeCallback();
  return auth;
};

const tokenBody = (request: { request: { body: unknown } }): Record<string, string> =>
  Object.fromEntries(new URLSearchParams(String(request.request.body)));

describe('Given the connection to Spotify', () => {
  afterEach(() => {
    vi.useRealTimers();
    TestBed.inject(HttpTestingController).verify();
    clearStorage();
  });

  describe('When the person connects', () => {
    it('Then the page leaves for Spotify with the key, the Redirect URI, the permissions and a PKCE challenge', async () => {
      expect.assertions(9);

      localStorage.setItem(STORAGE_KEYS.key, JSON.stringify({ clientId: CLIENT_ID, shared: false }));
      const { auth, browser } = authAt();

      await auth.signIn(SCREENS.playlist);

      const target = new URL(browser.leave.mock.calls[0]?.[0] ?? '');
      const pending = JSON.parse(sessionStorage.getItem(STORAGE_KEYS.signIn) ?? '{}') as Record<string, string>;
      const challenge = base64url(
        new Uint8Array(await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(pending['verifier']))),
      );
      expect(target.origin + target.pathname).toBe('https://accounts.spotify.com/authorize');
      expect(target.searchParams.get('client_id')).toBe(CLIENT_ID);
      expect(target.searchParams.get('response_type')).toBe('code');
      expect(target.searchParams.get('redirect_uri')).toBe(ROOT);
      expect(target.searchParams.get('scope')).toBe('playlist-modify-private user-top-read user-library-read');
      expect(target.searchParams.get('code_challenge_method')).toBe('S256');
      expect(target.searchParams.get('code_challenge')).toBe(challenge);
      expect(target.searchParams.get('state')).toBe(pending['state']);
      expect(pending['returnTo']).toBe(SCREENS.playlist);
    });

    it('Then without a key there is nothing to connect with', async () => {
      expect.assertions(1);

      await expect(authAt().auth.signIn(SCREENS.genres)).rejects.toThrow('no key');
    });
  });

  describe('When Spotify sends the person back', () => {
    it('Then the code leaves the address for the connect screen, and is exchanged for tokens', async () => {
      expect.assertions(10);

      const auth = comeBack('code=one-time&state=state');
      const outcome = auth.finishSignIn();

      const token = await nextRequest(TOKEN_URL);
      expect(token.request.headers.get('Content-Type')).toBe('application/x-www-form-urlencoded');
      expect(tokenBody(token)).toEqual({
        grant_type: 'authorization_code',
        code: 'one-time',
        redirect_uri: ROOT,
        client_id: CLIENT_ID,
        code_verifier: 'verifier',
      });
      token.flush({
        access_token: 'access',
        refresh_token: 'refresh',
        expires_in: 3600,
        scope: 'playlist-modify-private user-top-read',
      });
      const profile = await nextRequest(PROFILE_URL);
      expect(profile.request.headers.get('Authorization')).toBe('Bearer access');
      profile.flush({ display_name: 'Ada' });

      expect(await outcome).toEqual({ ok: true, returnTo: SCREENS.genres });
      expect(auth.connected()).toBe(true);
      expect(auth.userName()).toBe('Ada');
      expect(sessionStorage.getItem(STORAGE_KEYS.signIn)).toBeNull();
      expect(auth.scopes()).toEqual(['playlist-modify-private', 'user-top-read']);
      expect(auth.granted('user-top-read')).toBe(true);
      expect(auth.connection()).toBe(1);
    });

    it('Then a profile without a name and tokens without a refresh token or permissions still connect', async () => {
      expect.assertions(3);

      const auth = comeBack('code=one-time&state=state');
      const outcome = auth.finishSignIn();
      (await nextRequest(TOKEN_URL)).flush({ access_token: 'access', expires_in: 3600 });
      (await nextRequest(PROFILE_URL)).flush({ display_name: null });

      expect((await outcome)?.ok).toBe(true);
      expect(auth.userName()).toBe('');
      // Spotify's consent gives all the permissions asked or none: an answer that does not list them gave them all.
      expect(auth.scopes()).toEqual(['playlist-modify-private', 'user-top-read', 'user-library-read']);
    });

    it('Then a permission Spotify did not give is not taken for given', async () => {
      expect.assertions(2);

      const auth = comeBack('code=one-time&state=state');
      const outcome = auth.finishSignIn();
      (await nextRequest(TOKEN_URL)).flush({
        access_token: 'access',
        expires_in: 3600,
        scope: 'playlist-modify-private',
      });
      (await nextRequest(PROFILE_URL)).flush({ display_name: 'Ada' });
      await outcome;

      expect(auth.granted('playlist-modify-private')).toBe(true);
      expect(auth.granted('user-top-read')).toBe(false);
    });

    it('Then the address moves to the connect screen', () => {
      localStorage.setItem(STORAGE_KEYS.key, JSON.stringify({ clientId: CLIENT_ID, shared: false }));
      const { auth, browser } = authAt(`${ROOT}?code=one-time&state=state`);

      auth.takeCallback();

      expect(browser.address().href).toBe(`${ROOT}connect`);
    });

    it.each([
      ['an address without an answer', `${ROOT}genres`],
      ['an answer without a state', `${ROOT}?code=one-time`],
      ['a state without a code or an error', `${ROOT}?state=state`],
    ])('Then %s is not a sign-in', async (_, href) => {
      expect.assertions(2);

      const { auth, browser } = authAt(href);
      auth.takeCallback();

      expect(browser.replaceAddress).not.toHaveBeenCalled();
      expect(await auth.finishSignIn()).toBeUndefined();
    });
  });

  describe('When the sign-in does not end well', () => {
    it.each([
      ['the person said no', 'error=access_denied&state=state', 'denied'],
      ['Spotify failed', 'error=server_error&state=state', 'unavailable'],
      ['the state is not the one sent', 'code=one-time&state=other', 'expired'],
    ])('Then %s', async (_, answer, reason) => {
      expect.assertions(1);

      expect(await comeBack(answer).finishSignIn()).toEqual({ ok: false, reason, returnTo: SCREENS.genres });
    });

    it.each<unknown>([
      'nonsense',
      { broken: true },
      { clientId: CLIENT_ID },
      { clientId: CLIENT_ID, verifier: 'verifier' },
      { clientId: CLIENT_ID, verifier: 'verifier', state: 'state', returnTo: 'nowhere' },
    ])('Then a sign-in the page no longer remembers whole has expired, and goes back to the start', async pending => {
      expect.assertions(1);

      const auth = comeBack('code=one-time&state=state', pending);

      expect(await auth.finishSignIn()).toEqual({ ok: false, reason: 'expired', returnTo: SCREENS.start });
    });

    it.each([
      ['a key Spotify does not know', 400, { error: 'invalid_client' }, 'badKey'],
      ['a code used twice', 400, { error: 'invalid_grant' }, 'expired'],
      ['Spotify out of order', 503, 'down', 'unavailable'],
    ])('Then %s at the token exchange says so', async (_, status, body, reason) => {
      expect.assertions(1);

      const auth = comeBack('code=one-time&state=state');
      const outcome = auth.finishSignIn();
      (await nextRequest(TOKEN_URL)).flush(body, { status, statusText: 'Error' });

      expect(await outcome).toMatchObject({ ok: false, reason });
    });

    it('Then an account the key does not list is refused at the first call', async () => {
      expect.assertions(2);

      const auth = comeBack('code=one-time&state=state');
      const outcome = auth.finishSignIn();
      (await nextRequest(TOKEN_URL)).flush({ access_token: 'access', expires_in: 3600 });
      (await nextRequest(PROFILE_URL)).flush('Forbidden', { status: 403, statusText: 'Forbidden' });

      expect(await outcome).toMatchObject({ ok: false, reason: 'notAllowed' });
      expect(auth.connected()).toBe(false);
    });

    it('Then a Spotify that never answers counts as unavailable', async () => {
      expect.assertions(2);

      const auth = comeBack('code=one-time&state=state');
      vi.useFakeTimers();
      const outcome = auth.finishSignIn();
      const token = await nextRequest(TOKEN_URL);
      await vi.advanceTimersByTimeAsync(15_000);

      expect(await outcome).toMatchObject({ ok: false, reason: 'unavailable' });
      expect(token.cancelled).toBe(true);
    });
  });

  describe('When a request needs a token', () => {
    it('Then a valid token is used as it is', async () => {
      expect.assertions(1);

      storeConnection();

      expect(await authAt().auth.accessToken()).toBe('access');
    });

    it('Then a token about to expire is refreshed once, for all the requests waiting on it', async () => {
      expect.assertions(4);

      storeConnection({ expiresAt: Date.now() + 30_000 });
      const { auth } = authAt();
      const first = auth.accessToken();
      const second = auth.accessToken();
      const refresh = await nextRequest(TOKEN_URL);
      expect(tokenBody(refresh)).toEqual({
        grant_type: 'refresh_token',
        refresh_token: 'refresh',
        client_id: CLIENT_ID,
      });
      refresh.flush({ access_token: 'fresh', expires_in: 3600 });

      expect(await Promise.all([first, second])).toEqual(['fresh', 'fresh']);
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.session) ?? '{}') as Record<string, string>;
      expect(stored['refreshToken']).toBe('refresh');
      expect(stored['accessToken']).toBe('fresh');
    });

    it('Then a refresh keeps the permissions, unless Spotify lists others', async () => {
      expect.assertions(2);

      storeConnection({ expiresAt: 0 });
      const { auth } = authAt();
      const kept = auth.accessToken();
      (await nextRequest(TOKEN_URL)).flush({ access_token: 'fresh', expires_in: 0 });
      await kept;
      expect(auth.scopes()).toEqual(['playlist-modify-private', 'user-top-read', 'user-library-read']);

      const changed = auth.accessToken();
      (await nextRequest(TOKEN_URL)).flush({ access_token: 'fresher', expires_in: 3600, scope: '' });
      await changed;
      expect(auth.scopes()).toEqual([]);
    });

    it('Then a token Spotify refused is refreshed even before its expiry, keeping a new refresh token', async () => {
      expect.assertions(2);

      storeConnection();
      const { auth } = authAt();
      const token = auth.accessToken(true);
      (await nextRequest(TOKEN_URL)).flush({ access_token: 'fresh', refresh_token: 'new', expires_in: 3600 });

      expect(await token).toBe('fresh');
      expect(localStorage.getItem(STORAGE_KEYS.session)).toContain('"refreshToken":"new"');
    });

    it('Then a revoked refresh token disconnects the account', async () => {
      expect.assertions(2);

      storeConnection({ expiresAt: 0 });
      const { auth } = authAt();
      const token = auth.accessToken();
      (await nextRequest(TOKEN_URL)).flush({ error: 'invalid_grant' }, { status: 400, statusText: 'Bad Request' });

      await expect(token).rejects.toEqual(new SpotifyError('notConnected'));
      expect(auth.connected()).toBe(false);
    });

    it('Then a disconnect made while the token is refreshed wins: the new tokens are not kept', async () => {
      expect.assertions(3);

      storeConnection({ expiresAt: 0 });
      const { auth } = authAt();
      const token = auth.accessToken();
      const refresh = await nextRequest(TOKEN_URL);
      auth.signOut();
      refresh.flush({ access_token: 'fresh', refresh_token: 'new', expires_in: 3600 });

      await expect(token).rejects.toEqual(new SpotifyError('notConnected'));
      expect(auth.connected()).toBe(false);
      expect(localStorage.getItem(STORAGE_KEYS.session)).toBeNull();
    });

    it('Then a disconnect made in another tab while the token is refreshed wins too', async () => {
      expect.assertions(4);

      storeConnection({ expiresAt: 0 });
      const { auth } = authAt();
      const token = auth.accessToken();
      const refresh = await nextRequest(TOKEN_URL);
      // The other tab removes the session; the browser tells this tab only later.
      localStorage.removeItem(STORAGE_KEYS.session);
      refresh.flush({ access_token: 'fresh', refresh_token: 'new', expires_in: 3600 });

      await expect(token).rejects.toEqual(new SpotifyError('notConnected'));
      expect(auth.connected()).toBe(false);
      expect(auth.connection()).toBe(1);
      expect(localStorage.getItem(STORAGE_KEYS.session)).toBeNull();
    });

    it('Then a refresh Spotify cannot do now leaves the account connected', async () => {
      expect.assertions(2);

      storeConnection({ expiresAt: 0 });
      const { auth } = authAt();
      const token = auth.accessToken();
      (await nextRequest(TOKEN_URL)).flush('down', { status: 503, statusText: 'Unavailable' });

      await expect(token).rejects.toEqual(new SpotifyError('unavailable'));
      expect(auth.connected()).toBe(true);
    });

    it('Then without an account, or with an account of another key, there is no token', async () => {
      expect.assertions(3);

      await expect(authAt().auth.accessToken()).rejects.toEqual(new SpotifyError('notConnected'));
      TestBed.resetTestingModule();
      storeConnection({ clientId: 'fedcba9876543210fedcba9876543210' });
      const { auth } = authAt();
      expect(auth.connected()).toBe(false);
      await expect(auth.accessToken()).rejects.toEqual(new SpotifyError('notConnected'));
    });
  });

  it('Then disconnecting forgets the tokens and keeps the key', () => {
    storeConnection();
    const { auth } = authAt();
    expect(auth.granted('user-top-read')).toBe(true);

    auth.signOut();

    expect(auth.connected()).toBe(false);
    expect(auth.scopes()).toEqual([]);
    expect(auth.connection()).toBe(1);
    expect(localStorage.getItem(STORAGE_KEYS.session)).toBeNull();
    expect(TestBed.inject(SpotifyKeyService).clientId()).toBe(CLIENT_ID);
  });

  it('Then a disconnect in another tab disconnects this one at once, and a change that keeps the account does not', () => {
    storeConnection();
    const { auth } = authAt();
    const otherTab = (key: string | null): void => {
      window.dispatchEvent(new StorageEvent('storage', { key }));
    };

    // Another tab refreshes the tokens, or changes the language: the account stays.
    storeConnection();
    otherTab(STORAGE_KEYS.session);
    otherTab(LANGUAGE_STORAGE_KEY);
    expect([auth.connected(), auth.connection()]).toEqual([true, 0]);

    localStorage.removeItem(STORAGE_KEYS.session);
    otherTab(STORAGE_KEYS.session);
    expect([auth.connected(), auth.connection()]).toEqual([false, 1]);
    // The browser cleared by another tab: already disconnected, nothing changes.
    otherTab(null);
    expect(auth.connection()).toBe(1);
  });

  it('Then an account kept before the page remembered permissions stays connected, with none of them', () => {
    storeConnection({ scopes: null });
    const { auth } = authAt();

    expect(auth.connected()).toBe(true);
    expect(auth.scopes()).toEqual([]);
    expect(auth.granted('user-top-read')).toBe(false);
  });

  it.each([
    '"nonsense"',
    JSON.stringify({ clientId: CLIENT_ID }),
    JSON.stringify({ clientId: CLIENT_ID, accessToken: 'a' }),
    JSON.stringify({ clientId: CLIENT_ID, accessToken: 'a', refreshToken: 'r' }),
    JSON.stringify({ clientId: CLIENT_ID, accessToken: 'a', refreshToken: 'r', expiresAt: 1 }),
  ])('Then a broken account in the browser counts as not connected: %s', session => {
    localStorage.setItem(STORAGE_KEYS.key, JSON.stringify({ clientId: CLIENT_ID, shared: false }));
    localStorage.setItem(STORAGE_KEYS.session, session);

    const { auth } = authAt();

    expect(auth.connected()).toBe(false);
    expect(auth.userName()).toBeUndefined();
  });
});
