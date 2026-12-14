import { test as base, expect } from '@playwright/test';

import type { SpotifyFake } from './models/spotify-fake.model';
import { fakeSpotify } from './spotify';

/**
 * The tests' own `test`. Every request for another site that no fake answers is stopped, and fails the test with its
 * address: no test reaches the real Spotify, or anything else on the internet. The `spotify` fixture puts the fake
 * Spotify in place, and fails the test on a call it does not know.
 */
export const test = base.extend<{ noInternet: undefined; spotify: SpotifyFake }>({
  noInternet: [
    async ({ context, baseURL }, use) => {
      const home = new URL(baseURL ?? 'http://invalid').origin;
      const escaped: string[] = [];
      // The fakes are routes of the page, and a page's routes come before its context's.
      await context.route(
        url => url.origin !== home,
        async route => {
          escaped.push(`${route.request().method()} ${route.request().url()}`);
          await route.abort('blockedbyclient');
        },
      );
      await use(undefined);
      expect(escaped, 'requests that left for the internet, with no fake to answer them').toEqual([]);
    },
    { auto: true },
  ],
  spotify: async ({ page }, use) => {
    const fake = await fakeSpotify(page);
    await use(fake);
    expect(fake.unexpected, 'calls the fake Spotify does not know').toEqual([]);
  },
});

export { expect } from '@playwright/test';
