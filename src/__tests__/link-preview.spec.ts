import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SITE = 'https://kken94.github.io/glissando/';

const read = (path: string): Buffer => readFileSync(join(import.meta.dirname, '../..', path));

const page = new DOMParser().parseFromString(read('src/index.html').toString(), 'text/html');

/** What a `meta` line of the page says. */
const contentOf = (name: string): string =>
  page.querySelector(`meta[property="${name}"], meta[name="${name}"]`)?.getAttribute('content') ?? '';

/** The size of a JPEG, from the frame that opens the picture: before it come segments that say how long they are. */
const jpegSize = (file: Buffer): { width: number; height: number } => {
  const [baseline, progressive] = [0xc0, 0xc2];
  let at = 2;
  while (![baseline, progressive].includes(file.readUInt8(at + 1))) {
    at += 2 + file.readUInt16BE(at + 2);
  }
  return { width: file.readUInt16BE(at + 7), height: file.readUInt16BE(at + 5) };
};

describe('Given a link to the page, sent in a chat', () => {
  it('Then its preview has the name, a title and a text short enough to be shown whole', () => {
    expect(contentOf('og:site_name')).toBe('Glissando');
    expect(contentOf('og:title')).toMatch(/^.{20,65}$/);
    // WhatsApp shows about 80 characters of the text.
    expect(contentOf('og:description')).toMatch(/^.{20,80}$/);
  });

  it('Then its preview leads to the start of the page, whichever screen the link is of', () => {
    expect(contentOf('og:url')).toBe(SITE);
    expect(page.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(SITE);
  });

  it('Then its picture has a full address, the size the page says, and a weight every app accepts', () => {
    const picture = read('public/preview.jpg');
    const said = { width: Number(contentOf('og:image:width')), height: Number(contentOf('og:image:height')) };

    expect(contentOf('og:image')).toBe(`${SITE}preview.jpg`);
    expect(jpegSize(picture)).toEqual(said);
    expect(said).toEqual({ width: 1200, height: 630 });
    expect(picture.length).toBeLessThan(300_000);
    expect(contentOf('og:image:alt')).not.toBe('');
  });
});

describe('Given the icon for who reads no SVG', () => {
  it('Then it is a square of the size the page says, with no clear corners, which a phone would paint black', () => {
    const icon = page.querySelector('link[rel="icon"][type="image/png"]');
    const picture = read(`public/${icon?.getAttribute('href') ?? ''}`);
    const [width, height, colours] = [picture.readUInt32BE(16), picture.readUInt32BE(20), picture.readUInt8(25)];
    const opaque = 2;

    expect(page.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href')).toBe(icon?.getAttribute('href'));
    expect(`${width}x${height}`).toBe(icon?.getAttribute('sizes'));
    expect(width).toBe(height);
    expect(colours).toBe(opaque);
  });
});
