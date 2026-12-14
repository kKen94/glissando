import type { Screen } from './screen.type';

/** Why connecting failed: the person said no, Spotify refused the account or the key, or it took too long. */
export type ConnectFailure = 'denied' | 'notAllowed' | 'badKey' | 'expired' | 'unavailable';

/** How the sign-in ended, and the screen to go on to. */
export type ConnectOutcome = { readonly returnTo: Screen } & (
  { readonly ok: true } | { readonly ok: false; readonly reason: ConnectFailure }
);

/** The tokens of a connected account, for the key they were given to, and the person's name on Spotify. */
export interface Session {
  readonly clientId: string;
  readonly accessToken: string;
  readonly refreshToken: string;
  /** When the access token expires, in milliseconds since 1970. */
  readonly expiresAt: number;
  readonly name: string;
  /** The permissions the person gave; empty for a session kept before the page remembered them. */
  readonly scopes: readonly string[];
}

/** What the page keeps while the person is on Spotify's sign-in page. */
export interface PendingSignIn {
  readonly clientId: string;
  readonly verifier: string;
  readonly state: string;
  readonly returnTo: Screen;
}

/** What Spotify sends back in the address. */
export interface Callback {
  readonly code: string | null;
  readonly error: string | null;
  readonly state: string | null;
}

/** What Spotify's token endpoint answers, as far as the page reads it. */
export interface TokenResponse {
  readonly access_token: string;
  readonly refresh_token?: string;
  readonly expires_in: number;
  /** The permissions given, separated by spaces. */
  readonly scope?: string;
}
