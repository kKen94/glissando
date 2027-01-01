/**
 * Puts the faces of the page in the drawings of `docs/images`, then takes the pictures that phones and other apps show
 * for the page: `public/preview.jpg`, the drawing of `docs/images/preview.svg`, shown with a link to it; and, from
 * `public/favicon.svg`, `public/icon.png`, the icon for who reads no SVG, and the two larger ones of the installed app.
 *
 * Usage: `npm run pictures`, with Chrome installed, after a change to a face or to one of the drawings.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { type PageScreenshotOptions, type ViewportSize, chromium } from '@playwright/test';

import { withFaces } from './face-markup';

const ROOT = join(import.meta.dirname, '..');

for (const name of ['hero-dark', 'hero-light', 'preview']) {
  const file = join(ROOT, 'docs/images', `${name}.svg`);
  await writeFile(file, withFaces(await readFile(file, 'utf8')));
}

const browser = await chromium.launch({ channel: 'chrome' });

/** Photographs a drawing at the size given, edge to edge. */
const take = async (drawing: string, viewport: ViewportSize, options: PageScreenshotOptions): Promise<void> => {
  const page = await browser.newPage({ viewport });
  await page.setContent(`<style>*{margin:0}svg{display:block;width:100vw;height:100vh}</style>${drawing}`);
  await page.screenshot(options);
};

try {
  const preview = await readFile(join(ROOT, 'docs/images/preview.svg'), 'utf8');
  // This quality keeps the dark shades smooth, far below the 600 kB that WhatsApp accepts.
  const jpeg = { path: join(ROOT, 'public/preview.jpg'), type: 'jpeg', quality: 95 } as const;
  await take(preview, { width: 1200, height: 630 }, jpeg);

  const icon = await readFile(join(ROOT, 'public/favicon.svg'), 'utf8');
  // Full to the edges: who shows it rounds the corners its own way, and a phone would paint clear ones black.
  const square = icon.replace(/ rx="\d+"/, '');
  await take(square, { width: 192, height: 192 }, { path: join(ROOT, 'public/icon.png') });
  await take(square, { width: 512, height: 512 }, { path: join(ROOT, 'public/icon-512.png') });
  // Android may cut this one to its own shape, down to a circle four fifths as wide: the line stays inside it.
  const inside = `<style>body{background:#17161c}svg{box-sizing:border-box;padding:10vw}</style>${square}`;
  await take(inside, { width: 512, height: 512 }, { path: join(ROOT, 'public/icon-maskable.png') });
} finally {
  await browser.close();
}
