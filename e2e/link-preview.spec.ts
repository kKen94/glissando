import { SCREENS } from '@constants';

import { expect, test } from './fixtures';

/** What a `meta` line says, read as the app that makes a preview does: from the page as it arrives, not running it. */
const contentOf = (html: string, property: string): string =>
  new RegExp(`<meta property="${property}" content="([^"]+)"`).exec(html)?.[1] ?? '';

test.describe('Given a link to the page, sent in a chat', { tag: '@smoke' }, () => {
  test('Then the link to any screen gets the same page, and its picture and icon exist', async ({ request }) => {
    const start = await request.get('./');
    const html = await start.text();
    for (const screen of Object.values(SCREENS)) {
      const response = await request.get(`./${screen}`);
      expect(response.status(), `the status of /${screen}`).toBe(200);
      expect(await response.text(), `the page of /${screen}`).toBe(html);
    }

    expect(contentOf(html, 'og:title')).not.toBe('');
    // The address of the picture is that of the published page: here only its path counts.
    const picture = await request.get(new URL(contentOf(html, 'og:image')).pathname);
    expect(picture.status()).toBe(200);
    expect(picture.headers()['content-type']).toBe('image/jpeg');
    const icon = await request.get(`./${/rel="apple-touch-icon" href="([^"]+)"/.exec(html)?.[1] ?? 'none'}`);
    expect(icon.status()).toBe(200);
    expect(icon.headers()['content-type']).toBe('image/png');
  });

  test('Then an address that is of no screen opens the start', async ({ page }) => {
    const response = await page.goto('./no-such-screen');

    expect(response?.status()).toBe(404);
    await expect(page.getByTestId('start')).toBeVisible();
  });
});
