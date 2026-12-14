import { webcrypto } from 'node:crypto';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, type TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import type { EnvironmentProviders, Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { type Mock, vi } from 'vitest';

import { SPOTIFY_ACCOUNTS_URL, SPOTIFY_API_URL, SPOTIFY_SCOPES, STORAGE_KEYS } from '@constants';
import { BrowserService } from '@services';

/** A Client ID as Spotify gives them: 32 hexadecimal characters. */
export const CLIENT_ID = '0123456789abcdef0123456789abcdef';

/** The page's root in the tests. */
export const ROOT = 'https://example.org/glissando/';

/** Spotify's token endpoint. */
export const TOKEN_URL = `${SPOTIFY_ACCOUNTS_URL}/api/token`;

/** Spotify's profile endpoint, the first call to the Web API after a sign-in. */
export const PROFILE_URL = `${SPOTIFY_API_URL}/me`;

/** A browser at an address, which records where the page goes and changes its address as the page asks. */
export class FakeBrowser {
  readonly leave: Mock<(url: string) => void> = vi.fn();
  readonly replaceAddress: Mock<(url: string) => void> = vi.fn((url: string): void => {
    this.href = new URL(url, this.href).href;
  });

  constructor(private href = ROOT) {}

  address(): URL {
    return new URL(this.href);
  }

  root(): string {
    return ROOT;
  }

  randomBytes(length: number): Uint8Array {
    return Uint8Array.from({ length }, (_, index) => index);
  }

  async sha256(text: string): Promise<Uint8Array> {
    return new Uint8Array(await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  }
}

/**
 * The providers of a test that talks to a fake Spotify: a fake browser and a fake HTTP backend.
 *
 * @param browser The browser.
 * @returns The providers.
 */
export const provideFakeSpotify = (browser = new FakeBrowser()): (Provider | EnvironmentProviders)[] => [
  { provide: BrowserService, useValue: browser },
  provideHttpClient(),
  provideHttpClientTesting(),
];

/**
 * Stores a key and a connected account, as a past sign-in leaves them.
 *
 * @param session What to change in the account.
 * @param session.expiresAt When its token expires; in an hour by default.
 * @param session.clientId The key it was given to; the stored key by default.
 * @param session.scopes The permissions it was given: all the page asks for by default; null for a session stored
 *   before the page remembered them, which has no such field.
 */
export const storeConnection = ({
  expiresAt = Date.now() + 3_600_000,
  clientId = CLIENT_ID,
  scopes = [...SPOTIFY_SCOPES] as readonly string[] | null,
} = {}): void => {
  localStorage.setItem(STORAGE_KEYS.key, JSON.stringify({ clientId: CLIENT_ID, shared: false }));
  localStorage.setItem(
    STORAGE_KEYS.session,
    JSON.stringify({
      clientId,
      accessToken: 'access',
      refreshToken: 'refresh',
      expiresAt,
      name: 'Ada',
      ...(scopes === null ? {} : { scopes }),
    }),
  );
};

/**
 * Waits until the page has sent a request, then returns it. `match` takes the requests it finds off the list of open
 * ones, so it runs until it finds one, and the test fails when it finds more.
 *
 * @param match Which request.
 * @returns The request, to answer it.
 */
export const nextRequest = async (match: Parameters<HttpTestingController['match']>[0]): Promise<TestRequest> => {
  const http = TestBed.inject(HttpTestingController);
  let found: TestRequest[] = [];
  await vi.waitFor(() => {
    found = http.match(match);
    if (found.length === 0) {
      throw new Error('Not sent yet');
    }
  });
  const [request, ...others] = found;
  if (!request || others.length > 0) {
    throw new Error(`Expected one request, found ${found.length}`);
  }
  return request;
};
