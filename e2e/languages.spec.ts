import { LANGUAGES } from '@constants';
import { languagePath } from '@helpers';

import { SITE_URL } from '../scripts/pages/site-url.constants';
import { TITLES_AND_TEXTS, firstWordsIn } from './first-words';
import { expect, test } from './fixtures';
import { canonicalOf, contentOf } from './page-source';
import { CLIENT_ID } from './spotify';
import { textsOf } from './translations';

/** Where the pages say they are: the published site, or the one it will be when the tests run on the build. */
const SITE = new URL('/', process.env['BASE_URL'] ?? SITE_URL).href;

test.describe('Given who reads the page without running it', { tag: '@smoke' }, () => {
  test.use({ javaScriptEnabled: false });

  for (const language of LANGUAGES) {
    test(`Then the page in ${language} has the words of the first screen`, async ({ page }) => {
      await page.goto(`./${languagePath(language)}`);

      await expect(page.locator('html')).toHaveAttribute('lang', language);
      await expect(page.locator('gls-root .words')).toBeVisible();
      expect(await page.locator(`gls-root ${TITLES_AND_TEXTS}`).allTextContents()).toEqual(firstWordsIn(language));
    });
  }
});

test.describe('Given a search engine', { tag: '@smoke' }, () => {
  test('Then the list of the pages has one for each language, each at the address it says', async ({ request }) => {
    const addresses = LANGUAGES.map(language => new URL(languagePath(language), SITE).href);
    const robots = await request.get('./robots.txt');
    const map = await request.get('./sitemap.xml');

    expect([robots.status(), map.status()]).toEqual([200, 200]);
    expect(await robots.text()).toContain(`Sitemap: ${SITE}sitemap.xml\n`);
    expect([...(await map.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, address]) => address)).toEqual(addresses);
    for (const [index, language] of LANGUAGES.entries()) {
      const page = await request.get(`./${languagePath(language)}`);
      const html = await page.text();
      expect(page.status(), `the status of the page in ${language}`).toBe(200);
      expect([canonicalOf(html), contentOf(html, 'og:url')]).toEqual([addresses[index], addresses[index]]);
    }
  });
});

test.describe('Given the page of a language, in an English browser', () => {
  test.use({ locale: 'en-US' });

  for (const language of LANGUAGES) {
    test(`Then the first screen in ${language} says the same words as the page before it starts`, async ({ page }) => {
      await page.goto(`./${languagePath(language)}`);

      await expect(page.locator(`gls-welcome ${TITLES_AND_TEXTS}`)).toHaveText(firstWordsIn(language));
      await expect(page).toHaveTitle(textsOf(language)['page.title'] ?? '');
    });
  }

  test('Then the words of the page never show before the app starts', async ({ page }) => {
    // The script that starts the app waits: what is on screen meanwhile is what a slow phone shows.
    let start = (): void => undefined;
    const started = new Promise<void>(resolve => {
      start = resolve;
    });
    await page.route('**/main-*.js', async route => {
      await started;
      await route.continue();
    });
    await page.goto('./it', { waitUntil: 'commit' });
    const words = page.locator('gls-root .words');

    await expect(words).toBeAttached();
    await expect(words).toBeHidden();
    start();
    await expect(page.getByTestId('lead')).toBeVisible();
    await expect(words).not.toBeAttached();
  });

  test('Then the whole visit speaks it, through a reload and the sign-in of Spotify', async ({ page, spotify }) => {
    const it = textsOf('it');
    const title = page.locator('main h1');
    await page.goto('./it');
    await page.getByTestId('start').click();
    await expect(title).toHaveText(it['start.title'] ?? '');
    await page.reload();
    await expect(title).toHaveText(it['start.title'] ?? '');

    await page.getByTestId('mode-spotify').click();
    await page.getByTestId('client-id').fill(CLIENT_ID);
    await page.getByTestId('connect').click();

    await expect(page).toHaveURL(/\/genres$/);
    await expect(title).toHaveText(it['genres.title'] ?? '');
    expect(spotify.hits.token).toBe(1);
  });

  test('Then another language picked there has its own address, and a reload stays in it', async ({ page }) => {
    const lead = page.getByTestId('lead');
    const menu = page.getByTestId('language-menu');
    await page.goto('./it');

    await menu.selectOption('de');
    await expect(lead).toHaveText(textsOf('de')['welcome.text'] ?? '');
    await expect(page).toHaveURL('./de');
    await page.reload();
    await expect(lead).toHaveText(textsOf('de')['welcome.text'] ?? '');

    await menu.selectOption('en');
    await expect(lead).toHaveText(textsOf('en')['welcome.text'] ?? '');
    await expect(page).toHaveURL('./');
    await page.reload();
    await expect(lead).toHaveText(textsOf('en')['welcome.text'] ?? '');
  });

  test('Then one picked on a later screen is there going back, and after a reload', async ({ page }) => {
    const de = textsOf('de');
    await page.goto('./it');
    await page.getByTestId('start').click();
    await page.getByTestId('settings').click();
    await page.getByTestId('language-de').click();
    await expect(page.locator('main h1')).toHaveText(de['start.title'] ?? '');
    await page.keyboard.press('Escape');

    await page.goBack();
    await expect(page).toHaveURL('./de');
    await page.reload();
    await expect(page.getByTestId('lead')).toHaveText(de['welcome.text'] ?? '');
  });
});
