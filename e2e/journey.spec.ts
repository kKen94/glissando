import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { CLIENT_ID } from './spotify';
import { textsOf } from './translations';

const en = textsOf('en');

/** Collects what goes wrong on the page: its errors, and the console's. */
const watchProblems = (page: Page): string[] => {
  const problems: string[] = [];
  page.on('pageerror', error => problems.push(`page error: ${error.message}`));
  page.on('console', message => {
    if (message.type() === 'error') {
      problems.push(`console error: ${message.text()}`);
    }
  });
  return problems;
};

/** From the genres to the playlist: rock, no details, from sad to calm. */
const pickTastesAndMoods = async (page: Page): Promise<void> => {
  await expect(page).toHaveURL(/\/genres$/);
  await page.getByTestId('family-rock').click();
  await page.getByTestId('style-all').click();
  await page.getByTestId('next').click();
  await expect(page).toHaveURL(/\/details$/);
  await page.getByTestId('skip').click();
  await expect(page).toHaveURL(/\/feel$/);
  await page.getByTestId('face-sadness').click();
  await page.getByTestId('face-sadness').click();
  await page.getByTestId('next').click();
  await expect(page).toHaveURL(/\/goal$/);
  await page.getByTestId('face-peace').click();
  await page.getByTestId('face-peace').click();
  await page.getByTestId('next').click();
  await expect(page).toHaveURL(/\/playlist$/);
};

test.use({ locale: 'en-US' });

test.describe('Given a playlist made without Spotify', { tag: '@smoke' }, () => {
  test('Then the whole way works, and the playlist survives a reload', async ({ page }) => {
    const problems = watchProblems(page);

    await page.goto('./');
    await page.getByTestId('start').click();
    await page.getByTestId('mode-atlas').click();
    await pickTastesAndMoods(page);

    const tracks = page.locator('.track');
    await expect(tracks).toHaveCount(20);
    await expect(page.getByTestId('playlist-length')).toHaveText('20 songs · about 1 h 20 min');
    const first = await tracks.first().locator('b').textContent();
    await page.getByTestId('change').first().click();
    await expect(tracks.first().locator('b')).not.toHaveText(first ?? '');
    await page.getByTestId('toast-undo').click();
    await expect(tracks.first().locator('b')).toHaveText(first ?? '');

    await page.getByTestId('like').first().click();
    await expect(page.getByTestId('like').first()).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('copy-list').click();
    await expect(page.getByTestId('toast')).not.toBeEmpty();

    expect(problems).toEqual([]);
    // GitHub Pages answers an address with no file of its own with the site's 404.html, which is the page itself:
    // the status says 404 and the browser logs it, but the playlist comes back.
    const reloaded = await page.reload();
    expect(reloaded?.status()).toBe(404);
    await expect(tracks).toHaveCount(20);
  });

  test('Then a later visit starts from the moods', async ({ page }) => {
    await page.goto('./');
    await page.getByTestId('start').click();
    await page.getByTestId('mode-atlas').click();
    await pickTastesAndMoods(page);

    await page.goto('./');

    await expect(page).toHaveURL(/\/feel$/);
    await expect(page.locator('h1')).toHaveText(en['mood.feel.title'] ?? '');
  });
});

test.describe('Given a playlist saved in Spotify', () => {
  test('Then the person creates the key, connects, and finds the playlist in Spotify', async ({ page, spotify }) => {
    const problems = watchProblems(page);

    await page.goto('./');
    await page.getByTestId('start').click();
    await page.getByTestId('mode-spotify').click();
    await expect(page).toHaveURL(/\/key$/);
    await expect(page.getByTestId('redirect-uri')).toHaveText(new URL('./', page.url()).href);
    await page.getByTestId('client-id').fill(CLIENT_ID);
    await expect(page.getByTestId('key-saved')).toContainText('cdef');
    await page.getByTestId('connect').click();

    await pickTastesAndMoods(page);
    await expect(page.locator('img.cover')).toHaveCount(20);
    await page.getByTestId('add').click();

    await expect(page).toHaveURL(/\/done$/);
    await expect(page.getByTestId('done-text')).toContainText('20');
    await expect(page.getByTestId('open')).toHaveAttribute('href', 'https://open.spotify.com/playlist/p1');
    expect(spotify.saved.flat()).toHaveLength(20);
    // One search per song: the look-up started by the playlist and the one before the save do not repeat each other.
    expect(spotify.hits).toEqual({ authorize: 1, token: 1, me: 1, search: 20, create: 1 });
    expect(problems).toEqual([]);
  });

  test('Then a friend link carries the key, and the address forgets it', async ({ page, spotify }) => {
    await page.goto(`./#key=${CLIENT_ID}`);

    await expect(page.getByTestId('lead')).toHaveText(en['welcome.friend'] ?? '');
    expect(new URL(page.url()).hash).toBe('');
    await page.getByTestId('connect').click();
    await expect(page).toHaveURL(/\/genres$/);
    expect(spotify.hits.token).toBe(1);
  });
});
