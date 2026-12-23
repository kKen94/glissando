import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { CLIENT_ID } from './spotify';

/** The narrowest phone the page is made for, a small Android phone. */
const NARROW_PHONE = { width: 360, height: 740 };

/** Where the page keeps the language picked, as the language service writes it. */
const LANGUAGE_KEY = 'glissando.language';

/** How many pixels wider than the screen the page is: above 0 it scrolls sideways. */
const sidewaysOverflow = async (page: Page): Promise<number> =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Measures each screen it is told about, and expects every one of them to fit. */
const fitMeter = (page: Page): { measure: (screen: string) => Promise<void>; expectAllFit: () => void } => {
  const overflow: Record<string, number> = {};
  return {
    measure: async screen => {
      // The screen is drawn once its title is, and laid out by the next frame.
      await expect(page.locator('main h1')).toBeVisible();
      await page.evaluate(
        async () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      overflow[screen] = await sidewaysOverflow(page);
    },
    expectAllFit: () => {
      expect(overflow).toEqual(Object.fromEntries(Object.keys(overflow).map(screen => [screen, 0])));
    },
  };
};

// As a phone the browser counts a page wider than the screen; as a desktop it clips it, as the page asks, and hides it.
test.use({ viewport: NARROW_PHONE, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
test.skip(
  ({ browserName }) => browserName === 'firefox',
  'Firefox cannot act as a phone; the other browsers measure the page.',
);

for (const language of ['it', 'en', 'de', 'es', 'fr']) {
  test.describe(`Given the page in ${language} on a narrow phone`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript(({ key, code }) => localStorage.setItem(key, code), {
        key: LANGUAGE_KEY,
        code: language,
      });
    });

    test('Then no screen of the way with Spotify is wider than the phone', async ({ page, spotify }) => {
      const { measure, expectAllFit } = fitMeter(page);

      await page.goto('./');
      await measure('welcome');
      await page.getByTestId('start').click();
      await measure('start');
      await page.getByTestId('mode-spotify').click();
      await expect(page).toHaveURL(/\/key$/);
      await measure('key');
      await page.getByTestId('client-id').fill(CLIENT_ID);
      await expect(page.getByTestId('key-saved')).toContainText('cdef');
      await measure('key saved');
      await page.getByTestId('connect').click();
      await expect(page).toHaveURL(/\/genres$/);
      // The listening picks rock, and says so above the genres; the family opens on its styles.
      await expect(page.getByTestId('listening-picked')).toBeVisible();
      await page.getByTestId('family-rock').click();
      await measure('genres');
      await page.getByTestId('next').click();
      await expect(page).toHaveURL(/\/details$/);
      await measure('details');
      await page.getByTestId('skip').click();
      await expect(page).toHaveURL(/\/feel$/);
      await page.getByTestId('face-sadness').click();
      await page.getByTestId('face-tension').click();
      await measure('feel');
      await page.getByTestId('next').click();
      await expect(page).toHaveURL(/\/goal$/);
      await page.getByTestId('face-peace').click();
      await page.getByTestId('face-tenderness').click();
      await measure('goal');
      await page.getByTestId('next').click();
      await expect(page.locator('img.cover')).toHaveCount(20);
      await measure('playlist');
      await page.getByTestId('change').first().click();
      await expect(page.getByTestId('toast')).toBeVisible();
      await measure('playlist with a message');
      await page.getByTestId('settings').click();
      await expect(page.getByTestId('settings-sheet')).toBeVisible();
      await measure('settings');
      await page.getByTestId('settings-close').click();
      await page.getByTestId('add').click();
      await expect(page).toHaveURL(/\/done$/);
      await measure('done');

      expect(spotify.saved.flat()).toHaveLength(20);
      expectAllFit();
    });

    test('Then the playlist made without Spotify is not wider than the phone', async ({ page }) => {
      const { measure, expectAllFit } = fitMeter(page);

      await page.goto('./');
      await page.getByTestId('start').click();
      await page.getByTestId('mode-atlas').click();
      await page.getByTestId('family-rock').click();
      await page.getByTestId('style-all').click();
      await page.getByTestId('next').click();
      await page.getByTestId('skip').click();
      await page.getByTestId('face-sadness').click();
      await page.getByTestId('next').click();
      await page.getByTestId('face-peace').click();
      await page.getByTestId('next').click();
      await expect(page.locator('.track')).toHaveCount(20);
      await measure('playlist');
      await page.getByTestId('face').first().click();
      await expect(page.locator('gls-face-picker')).toBeVisible();
      await measure('playlist with the faces open');
      await page.getByTestId('face').first().click();
      await page.getByTestId('copy-list').click();
      await expect(page.getByTestId('toast')).toBeVisible();
      await measure('playlist with a message');

      expectAllFit();
    });
  });
}
