/**
 * Takes the two pictures that other apps show with a link to the page: `public/preview.jpg`, the drawing of
 * `docs/images/preview.svg`, and `public/icon.png`, the page's icon for who reads no SVG. The faces are the emoji of the
 * computer it runs on.
 *
 * Usage: `npm run pictures`, with Chrome installed, after a change to one of the two drawings.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { type PageScreenshotOptions, type ViewportSize, chromium } from '@playwright/test';

const ROOT = join(import.meta.dirname, '..');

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
  await take(icon.replace(/ rx="\d+"/, ''), { width: 192, height: 192 }, { path: join(ROOT, 'public/icon.png') });
} finally {
  await browser.close();
}
