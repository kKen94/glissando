import type { Page } from '@playwright/test';

import { fakeAtlas } from './atlas';
import { expect, test } from './fixtures';
import { CLIENT_ID } from './spotify';
import { textsOf } from './translations';

const en = textsOf('en');

/** The titles of the songs the fake open services bring, as the playlist shows them. */
const LIVE_TITLES = /^(Paper Lanterns|Quiet Harbour|Slow Tide)$/;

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

/**
 * From the genres to the playlist: a genre of rock, or all of rock, the artist typed if any and no other detail, from
 * sad to calm.
 */
const pickTastesAndMoods = async (
  page: Page,
  { style = 'genres.style.grunge', artist }: { style?: string; artist?: string } = {},
): Promise<void> => {
  await expect(page).toHaveURL(/\/genres$/);
  await page.getByTestId('family-rock').click();
  await page.getByTestId(`style-${style}`).click();
  await pickMoods(page, artist);
};

/** From the genres already picked to the playlist: the artist typed if any and no other detail, from sad to calm. */
const pickMoods = async (page: Page, artist?: string): Promise<void> => {
  await page.getByTestId('next').click();
  await expect(page).toHaveURL(/\/details$/);
  if (artist === undefined) {
    await page.getByTestId('skip').click();
  } else {
    await page.getByTestId('artist').fill(artist);
    await page.getByTestId('add-artist').click();
    await expect(page.getByTestId('artist-0')).toHaveText(artist);
    await page.getByTestId('next').click();
  }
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
  test('Then the whole way works, and the playlist survives a reload', async ({ page, openData }) => {
    const problems = watchProblems(page);

    await page.goto('./');
    await page.getByTestId('start').click();
    await page.getByTestId('mode-atlas').click();
    await pickTastesAndMoods(page);

    const tracks = page.locator('.track');
    await expect(tracks).toHaveCount(20);
    // An exact genre picked by hand starts its radio on the open services, and the songs found get their sound.
    expect(openData.hits.radios).toBeGreaterThan(0);
    expect(openData.hits.sound).toBeGreaterThan(0);
    await expect(page.getByTestId('late-sources')).toHaveCount(0);
    await expect(page.getByTestId('playlist-length')).toHaveText('20 songs · about 1 h 20 min');
    const first = await tracks.first().locator('b').textContent();
    await page.getByTestId('change').first().click();
    await expect(tracks.first().locator('b')).not.toHaveText(first ?? '');
    await page.getByTestId('toast-undo').click();
    await expect(tracks.first().locator('b')).toHaveText(first ?? '');

    await page.getByTestId('like').first().click();
    await expect(page.getByTestId('like').first()).toHaveAttribute('aria-pressed', 'true');
    // A face corrected: the song stays with it where the face belongs, or leaves its place to another.
    const face = page.getByTestId('face').first();
    const shown = (await face.textContent())?.trim() ?? '';
    await face.click();
    await page.locator('gls-face-picker button[aria-pressed="true"]').click();
    await expect(page.getByTestId('toast')).toContainText(shown);
    await expect(face).toHaveClass(/corrected/);
    await expect(page.locator('gls-face-picker')).toHaveCount(0);
    await page.getByTestId('copy-list').click();
    await expect(page.getByTestId('toast')).not.toBeEmpty();

    expect(problems).toEqual([]);
    // GitHub Pages answers an address with no file of its own with the site's 404.html, which is the page itself:
    // the status says 404 and the browser logs it, but the playlist comes back.
    const reloaded = await page.reload();
    expect(reloaded?.status()).toBe(404);
    await expect(tracks).toHaveCount(20);
  });

  test('Then a service that does not answer is named, and the playlist is made all the same', async ({
    page,
    openData,
  }) => {
    openData.down.add('ReccoBeats');

    await page.goto('./');
    await page.getByTestId('start').click();
    await page.getByTestId('mode-atlas').click();
    await pickTastesAndMoods(page);

    await expect(page.locator('.track')).toHaveCount(20);
    await expect(page.getByTestId('late-sources')).toContainText('ReccoBeats');
  });

  test('Then a song found by the radio of a genre reaches the playlist, not only the calls that found it', async ({
    page,
  }) => {
    await fakeAtlas(page);

    await page.goto('./');
    await page.getByTestId('start').click();
    await page.getByTestId('mode-atlas').click();
    await pickTastesAndMoods(page);

    await expect(page.locator('.track b').filter({ hasText: LIVE_TITLES }).first()).toBeVisible();
  });

  test('Then a family picked whole takes its songs from the atlas alone, and asks no open service', async ({
    page,
    openData,
  }) => {
    await page.goto('./');
    await page.getByTestId('start').click();
    await page.getByTestId('mode-atlas').click();
    await pickTastesAndMoods(page, { style: 'all' });

    await expect(page.locator('.track')).toHaveCount(20);
    expect(openData.hits).toEqual({ radios: 0, artists: 0, metadata: 0, sound: 0 });
  });

  test('Then a typed artist is searched, and a song its radio found reaches the playlist', async ({
    page,
    openData,
  }) => {
    await fakeAtlas(page);

    await page.goto('./');
    await page.getByTestId('start').click();
    await page.getByTestId('mode-atlas').click();
    await pickTastesAndMoods(page, { artist: 'The Made-Up Quartet' });

    const tracks = page.locator('.track');
    await expect(tracks).toHaveCount(20);
    // Not in the atlas, the artist is looked up by name, and its radio brings the songs of artists near it.
    expect(openData.hits.artists).toBeGreaterThan(0);
    await expect(tracks.locator('b').filter({ hasText: LIVE_TITLES }).first()).toBeVisible();
  });

  test('Then with few songs that suit it is shorter than asked and says why, until a size they can fill', async ({
    page,
  }) => {
    // Eight artists with a song each for the start, the middle and the end: a playlist of twenty takes two of each.
    const artists = Array.from({ length: 8 }, (_, place) => `Quiet Band ${place + 1}`);
    await fakeAtlas(page, {
      loud: 0,
      added: artists.map(artist => ({
        artist,
        titles: ['Leaving', 'Going', 'Arriving'].map(part => `${part} with ${artist}`),
      })),
    });

    await page.goto('./');
    await page.getByTestId('start').click();
    await page.getByTestId('mode-atlas').click();
    await pickTastesAndMoods(page, { style: 'all' });

    const tracks = page.locator('.track');
    const notice = page.getByTestId('shorter');
    await expect(notice).toHaveText(en['playlist.shorter'] ?? '');
    const songs = await tracks.count();
    expect(songs).toBeGreaterThan(6);
    expect(songs).toBeLessThanOrEqual(16);

    await page.reload();
    await expect(notice).toBeVisible();
    await expect(tracks).toHaveCount(songs);
    await page.getByTestId('playlist-size').fill('6');
    await expect(tracks).toHaveCount(6);
    await expect(notice).toHaveCount(0);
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
  test('Then the person creates the key, connects, and finds the playlist in Spotify', async ({
    page,
    spotify,
    openData,
  }) => {
    const problems = watchProblems(page);
    // Songs by an artist the person plays: the playlist takes one of them.
    await fakeAtlas(page, { added: [{ artist: 'Radiohead', titles: ['Creep', 'Karma Police', 'No Surprises'] }] });

    await page.goto('./');
    await page.getByTestId('start').click();
    await page.getByTestId('mode-spotify').click();
    await expect(page).toHaveURL(/\/key$/);
    await expect(page.getByTestId('redirect-uri')).toHaveText(new URL('./', page.url()).href);
    await page.getByTestId('client-id').fill(CLIENT_ID);
    await expect(page.getByTestId('key-saved')).toContainText('cdef');
    await expect(page.getByTestId('consent')).toContainText(en['spotify.consent'] ?? '');
    // The terms and the privacy policy open from the consent line, before the sign-in.
    await page.getByTestId('consent').getByTestId('legal-open').click();
    const legal = page.getByRole('dialog', { name: en['legal.title'] ?? '' });
    await expect(legal).toContainText(en['legal.terms.beneficiary'] ?? '');
    await legal.getByTestId('legal-close').click();
    await expect(legal).toBeHidden();
    await page.getByTestId('connect').click();

    // The listening picks the genres: rock, from Radiohead and Pearl Jam.
    await expect(page).toHaveURL(/\/genres$/);
    await expect(page.getByTestId('listening-picked')).toHaveText(en['listening.picked'] ?? '');
    await expect(page.getByTestId('family-rock')).toHaveClass(/\bhas\b/);
    await pickMoods(page);
    await expect(page.locator('img.cover')).toHaveCount(20);
    await expect(page.locator('small.familiar').first()).toBeVisible();
    await page.getByTestId('add').click();

    await expect(page).toHaveURL(/\/done$/);
    await expect(page.getByTestId('done-text')).toContainText('20');
    await expect(page.getByTestId('open')).toHaveAttribute('href', 'https://open.spotify.com/playlist/p1');
    expect(spotify.saved.flat()).toHaveLength(20);
    // One search per song: the look-up started by the playlist and the one before the save do not repeat each other.
    // The listening is read once, three periods for the artists and three for the songs.
    expect(spotify.hits).toEqual({
      authorize: 1,
      token: 1,
      me: 1,
      topArtists: 3,
      topTracks: 3,
      liked: 1,
      search: 20,
      create: 1,
    });
    // The genres came from the listening: nothing read from Spotify starts a radio of the open services.
    expect(openData.hits).toEqual({ radios: 0, artists: 0, metadata: 0, sound: 0 });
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

  test('Then an account connected before the page read listening gives the permission, and gets its genres', async ({
    page,
    spotify,
  }) => {
    // A session kept before the page remembered permissions: stored once, not again when Spotify sends the person back.
    await page.addInitScript(clientId => {
      if (location.hostname !== 'accounts.spotify.com' && sessionStorage.getItem('seeded') === null) {
        sessionStorage.setItem('seeded', 'yes');
        localStorage.setItem('glissando.spotify.key', JSON.stringify({ clientId, shared: false }));
        localStorage.setItem(
          'glissando.spotify.session',
          JSON.stringify({
            clientId,
            accessToken: 'old',
            refreshToken: 'old',
            expiresAt: Date.now() + 3_600_000,
            name: 'Ada',
          }),
        );
      }
    }, CLIENT_ID);

    await page.goto('./genres');
    // Opened at its own address, the screen comes from 404.html, which the browser logs: the problems count from here.
    const problems = watchProblems(page);
    await expect(page.getByTestId('listening-permission')).toContainText(en['listening.permission'] ?? '');
    expect(spotify.hits.topArtists).toBe(0);
    await page.getByTestId('listening-allow').click();

    await expect(page).toHaveURL(/\/genres$/);
    await expect(page.getByTestId('listening-picked')).toBeVisible();
    expect(spotify.hits.authorize).toBe(1);
    expect(spotify.hits.topArtists).toBe(3);
    expect(spotify.hits.liked).toBe(1);
    expect(problems).toEqual([]);
  });
});
