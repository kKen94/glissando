/**
 * Opens the production build on the oldest browsers it is made for (.browserslistrc, ADR 0010), on a phone and on a
 * computer: it makes a playlist without errors, every style rule is one the browser understands, and the drawings have
 * their colors. A browser drops in silence what it does not know, so a page can work, and be tested on today's browsers,
 * with no colors on theirs.
 *
 * `npm run e2e:old` runs it in Playwright's image of February 2022, with Chromium 100, Firefox 96 and the engine of
 * Safari 15.4 (run.sh). So it is plain JavaScript for the Node and the Playwright of that time, with its own server.
 *
 * Usage: `node e2e/old-browsers/check.mjs <folder of playwright-core>`, after `npm run build`.
 */
import assert from 'node:assert/strict';
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';
import process from 'node:process';
import { URL, fileURLToPath } from 'node:url';

import { unknownStyles } from './unknown-styles.mjs';

const REPOSITORY = fileURLToPath(new URL('../..', import.meta.url));
const BUILD = join(REPOSITORY, 'dist', 'glissando', 'browser');
const PICTURES = join(REPOSITORY, 'test-results', 'old-browsers');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
};
/** The columns of the ten faces, and the color of the page, as the style sheet has them. */
const SCREENS = [
  {
    name: 'phone',
    viewport: { width: 390, height: 844 },
    colorScheme: 'light',
    columns: 5,
    paper: 'rgb(255, 255, 255)',
  },
  {
    name: 'computer',
    viewport: { width: 1280, height: 860 },
    colorScheme: 'dark',
    columns: 10,
    paper: 'rgb(18, 17, 23)',
  },
];
/**
 * The only rule that the image may not understand: its engine of Safari runs on Linux, where the color of a slider was
 * still switched off. The real Safari 15.4 has it.
 */
const ONLY_ON_APPLE = / { accent-color:/;

const server = createServer((request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
  const file = [pathname, `${pathname}.html`, `${pathname}index.html`]
    .map(name => join(BUILD, name))
    .find(name => existsSync(name) && statSync(name).isFile());
  response.writeHead(file ? 200 : 404, { 'content-type': TYPES[extname(file ?? '')] ?? 'text/plain' });
  if (file) {
    createReadStream(file).pipe(response);
  } else {
    response.end();
  }
});

/** From the first screen to the playlist, without Spotify: a genre of rock, from sad to calm. */
const makePlaylist = async (page, origin, seen) => {
  const press = async (name, times = 1) => {
    for (let time = 0; time < times; time += 1) {
      await page.click(`[data-automation="${name}"]`);
    }
  };
  await page.goto(`${origin}/it`);
  await page.waitForSelector('[data-automation="start"]');
  await seen('welcome');
  await press('start');
  await page.waitForURL('**/start');
  await seen('start');
  await press('mode-atlas');
  await page.waitForURL('**/genres');
  await press('family-rock');
  await press('style-genres.style.grunge');
  await seen('genres');
  await press('next');
  await page.waitForURL('**/details');
  await seen('details');
  await press('skip');
  await page.waitForURL('**/feel');
  await press('face-sadness', 2);
  await seen('feel');
  await press('next');
  await page.waitForURL('**/goal');
  await press('face-peace', 2);
  await press('next');
  await page.waitForURL('**/playlist');
  // The page itself waits up to 15 seconds for the open services.
  await page.waitForSelector('[data-automation="track-9"]', { timeout: 60_000 });
  await page.click('[data-automation="track-0"] [data-automation="face"]');
  await seen('playlist');
};

/**
 * The drawings are painted by gradients, and a browser that does not find one says nothing. Without its own, the line of
 * the first screen would not be there: hiding it would leave the same picture.
 */
const seeLine = async page => {
  const show = async visibility =>
    page.$$eval('.glissando', (lines, value) => lines.forEach(line => (line.style.visibility = value)), visibility);
  const withLine = await page.screenshot();
  await show('hidden');
  const withoutLine = await page.screenshot();
  await show('');
  assert.ok(!withLine.equals(withoutLine), 'the line of the first screen is not there');
};

/** And each face has two: without them its disc is as light at the top as at the bottom. */
const seeFaces = async page => {
  const disc = await page.$eval('[data-automation="face-peace"] svg', face => {
    const { left, top, width, height } = face.getBoundingClientRect();
    return { middle: left + width / 2, top: top + height * 0.06, bottom: top + height * 0.94 };
  });
  // Two pictures of one pixel are equal when their color is.
  const pixelAt = async y =>
    page.screenshot({ clip: { x: Math.round(disc.middle), y: Math.round(y), width: 1, height: 1 } });
  const [top, bottom] = [await pixelAt(disc.top), await pixelAt(disc.bottom)];
  assert.ok(!top.equals(bottom), 'the faces have no light on them');
};

/**
 * A promise that only ever fails, with the first error of the page: one that nobody catches, or one of a screen, which
 * Angular catches and writes in the console. They are heard inside the page: with the engine of Safari, the Playwright
 * of 2022 calls an error of the page also a request that failed, and here those to the open services all do.
 */
const errorOf = async context => {
  let fail;
  const error = new Promise((_resolve, reject) => {
    fail = reject;
  });
  await context.exposeFunction('failCheck', text => fail(new Error(text)));
  await context.addInitScript(() => {
    const tell = (...words) => window.failCheck(words.join(' '));
    window.console.error = tell;
    window.addEventListener('error', event => tell(event.message));
    window.addEventListener('unhandledrejection', event => tell(event.reason));
  });
  // In an object: a promise returned as it is would be waited for.
  return { error };
};

const check = async (browserType, origin, screen) => {
  const browser = await browserType.launch();
  try {
    const { name, viewport, colorScheme, columns, paper } = screen;
    const context = await browser.newContext({ viewport, colorScheme, locale: 'it-IT', reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    const { error } = await errorOf(context);
    // The open services do not answer: the songs come from the atlas alone.
    await context.route(
      url => url.origin !== origin,
      route => route.abort(),
    );
    const pictureOf = step => join(PICTURES, `${browserType.name()}-${name}-${step}.png`);
    const unknown = new Set();
    const made = makePlaylist(page, origin, async step => {
      for (const rule of await page.evaluate(unknownStyles)) {
        unknown.add(rule);
      }
      if (step === 'welcome') {
        await seeLine(page);
      }
      if (step === 'feel') {
        await seeFaces(page);
        const grid = await page.$eval('.faces', faces => getComputedStyle(faces).gridTemplateColumns);
        assert.equal(grid.split(' ').length, columns, 'the faces are not in the columns of this screen');
      }
      assert.equal(await page.$eval('body', body => getComputedStyle(body).backgroundColor), paper);
      await page.screenshot({ path: pictureOf(step), fullPage: true });
    });
    try {
      await Promise.race([made, error]);
    } catch (reason) {
      // Without the picture the reason still counts.
      await page.screenshot({ path: pictureOf('stopped'), fullPage: true }).catch(() => undefined);
      throw reason;
    }
    const missing = [...unknown].filter(rule => browserType.name() !== 'webkit' || !ONLY_ON_APPLE.test(rule));
    assert.deepEqual(missing, [], 'this browser does not understand some style rules');
    return browser.version();
  } finally {
    await browser.close();
  }
};

const playwright = createRequire(import.meta.url)(process.argv[2] ?? 'playwright-core');
mkdirSync(PICTURES, { recursive: true });
await new Promise(ready => server.listen(0, '127.0.0.1', ready));
const origin = `http://127.0.0.1:${server.address().port}`;
for (const browserType of [playwright.chromium, playwright.firefox, playwright.webkit]) {
  for (const screen of SCREENS) {
    try {
      const version = await check(browserType, origin, screen);
      process.stdout.write(`✓ ${browserType.name()} ${version}, ${screen.name}\n`);
    } catch (error) {
      process.exitCode = 1;
      // GitHub shows a line that starts so beside the run.
      const message = error.message.replace(/\s*\n\s*/g, ' ');
      process.stdout.write(`::error::${browserType.name()}, ${screen.name}: ${message}\n`);
    }
  }
}
server.close();
