import { test as base, expect } from '@playwright/test';

import type { OpenDataFake } from './models/open-data-fake.model';
import type { SpotifyFake } from './models/spotify-fake.model';
import { fakeOpenData } from './open-data';
import { fakeSpotify } from './spotify';

/**
 * The tests' own `test`. Every request for another site that no fake answers is stopped, and fails the test with its
 * address: no test reaches the real Spotify, or anything else on the internet. The `spotify` fixture puts the fake
 * Spotify in place, and fails the test on a call it does not know. The `openData` fixture, on in every test, stands in
 * for ListenBrainz, MusicBrainz and ReccoBeats, which every playlist asks for new songs.
 */
export const test = base.extend<{ noInternet: undefined; openData: OpenDataFake; spotify: SpotifyFake }>({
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
  openData: [
    async ({ page }, use) => {
      const fake = await fakeOpenData(page);
      await use(fake);
      expect(fake.unexpected, 'calls the fake open services do not know').toEqual([]);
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
