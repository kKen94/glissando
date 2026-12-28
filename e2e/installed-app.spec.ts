import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { pickTastesAndMoods } from './way';

/** How many of the files the installed app keeps are not on the device yet. */
const filesToCome = async (page: Page): Promise<number> =>
  page.evaluate(async () => {
    const list = (await (await fetch('ngsw.json')).json()) as { assetGroups: { urls: string[] }[] };
    const urls = list.assetGroups.flatMap(group => group.urls);
    const kept = await Promise.all(urls.map(async url => caches.match(url)));
    return kept.filter(file => !file).length;
  });

test.describe('Given the page installed as an app', { tag: '@smoke' }, () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'Playwright takes the network away from Chromium’s only.');

  test('Then with no network it opens again, and makes a playlist from the atlas', async ({ page, context }) => {
    // The first copy waits for the page to be quiet, and is the whole atlas.
    test.slow();
    const worker = await (await page.request.get('service-worker.js')).text();
    test.skip(worker.includes('safety-worker.js'), 'The copy is being taken off the devices: see CONTRIBUTING.md.');
    // What an iPhone says in an app opened from its icon.
    await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
    await page.goto('./');
    await expect.poll(async () => filesToCome(page), { timeout: 60_000 }).toBe(0);

    await context.setOffline(true);
    await page.goto('./');
    await page.getByTestId('start').click();
    await page.getByTestId('mode-atlas').click();
    await pickTastesAndMoods(page, { style: 'all' });

    await expect(page.locator('.track')).toHaveCount(20);
  });
});
