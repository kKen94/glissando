import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';

import {
  SCREENS,
  SPOTIFY_ACCOUNTS_URL,
  SPOTIFY_API_URL,
  SPOTIFY_SCOPES,
  SPOTIFY_TIMEOUT_MS,
  STORAGE_KEYS,
  TOKEN_MARGIN_MS,
} from '@constants';
import { base64url, isRecord, isScreen, scopesOf, stringsOf } from '@helpers';
import {
  type Callback,
  type ConnectFailure,
  type ConnectOutcome,
  type PendingSignIn,
  type Screen,
  type Session,
  SpotifyError,
  type TokenResponse,
} from '@models';

import { BrowserService } from './browser.service';
import { SpotifyKeyService } from './spotify-key.service';
import { StorageService } from './storage.service';

/**
 * Connects a Spotify account with the Authorization Code flow with PKCE, the one Spotify documents for pages without
 * a server: no secret, a one-time code exchanged for tokens, and the tokens kept in this browser only.
 */
@Injectable({ providedIn: 'root' })
export class SpotifyAuthService {
  private readonly http = inject(HttpClient);
  private readonly browser = inject(BrowserService);
  private readonly storage = inject(StorageService);
  private readonly key = inject(SpotifyKeyService);
  private readonly session = signal<Session | undefined>(this.load());
  private readonly connections = signal(0);
  private callback: Callback | undefined;
  private refreshing: Promise<string> | undefined;

  /** Whether an account is connected with the current key. */
  readonly connected = computed(() => {
    const session = this.session();
    return session !== undefined && session.clientId === this.key.clientId();
  });

  /** The connected person's name on Spotify. */
  readonly userName = computed(() => (this.connected() ? this.session()?.name : undefined));

  /** The permissions the connected person gave; none when no account is connected. */
  readonly scopes = computed<readonly string[]>(() => (this.connected() ? this.session()?.scopes : undefined) ?? []);

  /**
   * A number that changes at every sign-in and sign-out, so what the page read for one connection is never taken for
   * another's.
   */
  readonly connection = this.connections.asReadonly();

  constructor() {
    // A disconnect in another tab removes the session from the browser: this tab is disconnected too, at once.
    this.storage.watch(STORAGE_KEYS.session, () => {
      if (this.load() === undefined) {
        this.drop();
      }
    });
  }

  /**
   * Whether the connected person gave a permission.
   *
   * @param scope The permission, such as `user-top-read`.
   * @returns Whether they gave it; false when no account is connected.
   */
  granted(scope: string): boolean {
    return this.scopes().includes(scope);
  }

  /**
   * Leaves for Spotify's sign-in page, which comes back to the page's root with a one-time code.
   *
   * @param returnTo The screen to show once connected.
   * @returns When the page has started leaving.
   */
  async signIn(returnTo: Screen): Promise<void> {
    const clientId = this.key.clientId();
    if (clientId === undefined) {
      throw new Error('There is no key to sign in with.');
    }
    const verifier = base64url(this.browser.randomBytes(48));
    const state = base64url(this.browser.randomBytes(16));
    const challenge = base64url(await this.browser.sha256(verifier));
    const pending: PendingSignIn = { clientId, verifier, state, returnTo };
    this.storage.write('session', STORAGE_KEYS.signIn, pending);
    const query = new URLSearchParams({
      client_id: clientId,
      response_type: 'code',
      redirect_uri: this.key.redirectUri(),
      scope: SPOTIFY_SCOPES.join(' '),
      state,
      code_challenge_method: 'S256',
      code_challenge: challenge,
    });
    this.browser.leave(`${SPOTIFY_ACCOUNTS_URL}/authorize?${query.toString()}`);
  }

  /**
   * Takes Spotify's answer from the address and moves to the connect screen, so the code never stays in the address
   * or in the history. Runs before the first screen.
   */
  takeCallback(): void {
    const address = this.browser.address();
    const query = address.searchParams;
    if (!query.has('state') || (!query.has('code') && !query.has('error'))) {
      return;
    }
    this.callback = { code: query.get('code'), error: query.get('error'), state: query.get('state') };
    this.browser.replaceAddress(new URL(SCREENS.connect, this.browser.root()).href);
  }

  /**
   * Finishes the sign-in Spotify came back from: checks it, exchanges the code for tokens, and checks that Spotify
   * lets this account use this key.
   *
   * @returns How it ended, or undefined when there is no sign-in to finish.
   */
  async finishSignIn(): Promise<ConnectOutcome | undefined> {
    const callback = this.callback;
    this.callback = undefined;
    if (!callback) {
      return undefined;
    }
    const pending = this.readPending();
    this.storage.remove('session', STORAGE_KEYS.signIn);
    const returnTo = pending?.returnTo ?? SCREENS.start;
    const fail = (reason: ConnectFailure): ConnectOutcome => ({ ok: false, reason, returnTo });
    if (!pending || pending.state !== callback.state) {
      return fail('expired');
    }
    if (callback.code === null) {
      return fail(callback.error === 'access_denied' ? 'denied' : 'unavailable');
    }
    try {
      const tokens = await this.requestTokens({
        grant_type: 'authorization_code',
        code: callback.code,
        redirect_uri: this.key.redirectUri(),
        client_id: pending.clientId,
        code_verifier: pending.verifier,
      });
      const name = await this.profileName(tokens.access_token);
      this.keep({
        clientId: pending.clientId,
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token ?? '',
        expiresAt: Date.now() + tokens.expires_in * 1000,
        name,
        scopes: scopesOf(tokens.scope, SPOTIFY_SCOPES),
      });
      this.connections.update(count => count + 1);
      return { ok: true, returnTo };
    } catch (error) {
      return fail(this.connectFailureOf(error));
    }
  }

  /**
   * A valid access token, refreshed first when it is about to expire.
   *
   * @param force Refresh even if it has not expired, after Spotify refused it.
   * @returns The token.
   * @throws {SpotifyError} `notConnected` when no account is connected or the refresh token stopped working.
   */
  async accessToken(force = false): Promise<string> {
    const session = this.session();
    if (!session || !this.connected()) {
      throw new SpotifyError('notConnected');
    }
    if (!force && session.expiresAt - TOKEN_MARGIN_MS > Date.now()) {
      return session.accessToken;
    }
    this.refreshing ??= this.refresh(session).finally(() => {
      this.refreshing = undefined;
    });
    return this.refreshing;
  }

  /** Disconnects the account: the tokens are forgotten. The key stays, to connect again with one tap. */
  signOut(): void {
    this.session.set(undefined);
    this.connections.update(count => count + 1);
    this.storage.remove('local', STORAGE_KEYS.session);
  }

  private async refresh(session: Session): Promise<string> {
    const connection = this.connections();
    let tokens: TokenResponse;
    try {
      tokens = await this.requestTokens({
        grant_type: 'refresh_token',
        refresh_token: session.refreshToken,
        client_id: session.clientId,
      });
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 400) {
        // The refresh token was revoked or has expired: the person connects again.
        this.signOut();
        throw new SpotifyError('notConnected');
      }
      throw new SpotifyError('unavailable');
    }
    // A disconnect made while Spotify answered, in this tab or in another one, wins: the new tokens are not kept.
    if (this.connections() !== connection || this.load() === undefined) {
      this.drop();
      throw new SpotifyError('notConnected');
    }
    this.keep({
      ...session,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token ?? session.refreshToken,
      expiresAt: Date.now() + tokens.expires_in * 1000,
      scopes: scopesOf(tokens.scope, session.scopes),
    });
    return tokens.access_token;
  }

  /** Forgets the session of this tab, when another tab removed it from the browser; already forgotten, nothing. */
  private drop(): void {
    if (this.session() !== undefined) {
      this.session.set(undefined);
      this.connections.update(count => count + 1);
    }
  }

  private async requestTokens(fields: Readonly<Record<string, string>>): Promise<TokenResponse> {
    return firstValueFrom(
      this.http
        .post<TokenResponse>(`${SPOTIFY_ACCOUNTS_URL}/api/token`, new URLSearchParams(fields).toString(), {
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        })
        .pipe(timeout(SPOTIFY_TIMEOUT_MS)),
    );
  }

  /** Spotify checks who may use a key here, at the first call to the Web API: a person not allowed gets a 403. */
  private async profileName(accessToken: string): Promise<string> {
    const profile = await firstValueFrom(
      this.http
        .get<{ display_name?: string | null }>(`${SPOTIFY_API_URL}/me`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        })
        .pipe(timeout(SPOTIFY_TIMEOUT_MS)),
    );
    return profile.display_name ?? '';
  }

  private connectFailureOf(error: unknown): ConnectFailure {
    if (!(error instanceof HttpErrorResponse)) {
      return 'unavailable';
    }
    const code: unknown = isRecord(error.error) ? error.error['error'] : undefined;
    if (error.status === 403) {
      return 'notAllowed';
    }
    if (code === 'invalid_client') {
      return 'badKey';
    }
    return code === 'invalid_grant' ? 'expired' : 'unavailable';
  }

  private keep(session: Session): void {
    this.session.set(session);
    this.storage.write('local', STORAGE_KEYS.session, session);
  }

  private load(): Session | undefined {
    const value = this.storage.read('local', STORAGE_KEYS.session);
    if (!isRecord(value)) {
      return undefined;
    }
    const { clientId, accessToken, refreshToken, expiresAt, name } = value;
    // A session kept before the page remembered the permissions has none: the page asks again for the ones it needs.
    return typeof clientId === 'string' &&
      typeof accessToken === 'string' &&
      typeof refreshToken === 'string' &&
      typeof expiresAt === 'number' &&
      typeof name === 'string'
      ? { clientId, accessToken, refreshToken, expiresAt, name, scopes: stringsOf(value['scopes']) }
      : undefined;
  }

  private readPending(): PendingSignIn | undefined {
    const value = this.storage.read('session', STORAGE_KEYS.signIn);
    if (!isRecord(value)) {
      return undefined;
    }
    const { clientId, verifier, state, returnTo } = value;
    return typeof clientId === 'string' &&
      typeof verifier === 'string' &&
      typeof state === 'string' &&
      isScreen(returnTo)
      ? { clientId, verifier, state, returnTo }
      : undefined;
  }
}
