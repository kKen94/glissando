import type { Page } from '@playwright/test';

import { STORAGE_KEYS } from '@constants';

import { brokenLines } from './broken-lines';
import { expect, test } from './fixtures';
import { CLIENT_ID } from './spotify';

/** The narrowest phone the page is made for, a small Android phone. */
const NARROW_PHONE = { width: 360, height: 740 };

/** A computer's window, where two links fit on one row. */
const COMPUTER = { width: 1280, height: 800 };

/** The least space between two links on the same row, in pixels: with less, two links read as one. */
const LINKS_GAP = 8;

/** Opens the page in a language, as if the person had picked it on an earlier visit. */
const pickLanguage = async (page: Page, language: string): Promise<void> => {
  await page.addInitScript(({ key, picked }) => localStorage.setItem(key, picked), {
    key: STORAGE_KEYS.language,
    picked: JSON.stringify(language),
  });
};

/** How many pixels wider than the screen the page is: above 0 it scrolls sideways. */
const sidewaysOverflow = async (page: Page): Promise<number> =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** The underlined links that touch the next one on the same row, each pair by its texts. */
const touchingLinks = async (page: Page): Promise<string[]> =>
  page.evaluate(gap => {
    // A link in a text may go on to the next line: each of its lines is a box of its own.
    const boxes = [...document.querySelectorAll<HTMLElement>('a, button, button > span')]
      .filter(link => link.checkVisibility() && getComputedStyle(link).textDecorationLine === 'underline')
      .flatMap(link => [...link.getClientRects()].map(box => ({ link, box })));
    return boxes.flatMap(({ link, box }) =>
      boxes
        .filter(
          next =>
            next.link !== link &&
            next.box.left >= box.left &&
            next.box.left - box.right < gap &&
            next.box.top < box.bottom &&
            box.top < next.box.bottom,
        )
        .map(next => `${link.textContent.trim()} | ${next.link.textContent.trim()}`),
    );
  }, LINKS_GAP);

/** The buttons narrower than their own text, which comes out of them or is cut, each by its text. */
const tightButtons = async (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll('button')]
      // Each of the two widths is rounded on its own: a pixel between them may be no more than that.
      .filter(button => button.checkVisibility() && button.scrollWidth - button.clientWidth > 1)
      .map(button => button.textContent.trim()),
  );

/**
 * The controls on which Safari, on an iPhone, takes two quick taps for a request to zoom, each by its name. No browser of
 * these tests does that, so this reads the style that asks Safari not to.
 */
const zoomingControls = async (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll('a, button, summary')]
      .filter(control => getComputedStyle(control).touchAction !== 'manipulation')
      .map(control => control.getAttribute('aria-label') ?? control.textContent.trim()),
  );

/**
 * Measures each screen it is told about, and expects every one of them to fit, with its links apart, its buttons as wide
 * as their text, its consent text in one piece and no control that zooms it.
 */
const fitMeter = (page: Page): { measure: (screen: string) => Promise<void>; expectAllFit: () => void } => {
  const overflow: Record<string, number> = {};
  const touching: string[] = [];
  const tight: string[] = [];
  const broken: string[] = [];
  const zooming: string[] = [];
  return {
    measure: async screen => {
      // The screen is drawn once its title is, and laid out by the next frame.
      await expect(page.locator('main h1')).toBeVisible();
      await page.evaluate(
        async () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      overflow[screen] = await sidewaysOverflow(page);
      touching.push(...(await touchingLinks(page)).map(links => `${screen}: ${links}`));
      tight.push(...(await tightButtons(page)).map(text => `${screen}: ${text}`));
      broken.push(...(await brokenLines(page)).map(line => `${screen}: ${line}`));
      zooming.push(...(await zoomingControls(page)).map(text => `${screen}: ${text}`));
    },
    expectAllFit: () => {
      expect(overflow).toEqual(Object.fromEntries(Object.keys(overflow).map(screen => [screen, 0])));
      expect(touching).toEqual([]);
      expect(tight).toEqual([]);
      expect(broken).toEqual([]);
      expect(zooming).toEqual([]);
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
    test.beforeEach(async ({ page }) => pickLanguage(page, language));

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
      await page.locator('gls-face-picker button[aria-pressed="false"]').first().click();
      await expect(page.getByTestId('toast')).toBeVisible();
      await measure('playlist with a corrected face');
      await page.getByTestId('copy-list').click();
      await expect(page.getByTestId('toast')).toBeVisible();
      await measure('playlist with a message');

      expectAllFit();
    });
  });

  test.describe(`Given the page in ${language} on a computer`, () => {
    test.use({ viewport: COMPUTER, isMobile: false, hasTouch: false });

    test('Then no link of the settings touches the next one', async ({ page }) => {
      const { measure, expectAllFit } = fitMeter(page);

      await pickLanguage(page, language);
      await page.goto('./');
      await page.getByTestId('start').click();
      await page.getByTestId('settings').click();
      await expect(page.getByTestId('report')).toBeVisible();
      await measure('settings');

      expectAllFit();
    });
  });
}
