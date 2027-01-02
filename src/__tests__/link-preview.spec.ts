import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { DEFAULT_LANGUAGE, LANGUAGES } from '@constants';
import { languagePath } from '@helpers';

import { SITE_URL } from '../../scripts/pages/site-url.constants';
import { pageIn } from './_page';
import { PUBLIC_DIR } from './_paths';
import { iconOf } from './_png';

/** What a `meta` line of a page says. */
const contentOf = (page: Document, name: string): string =>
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

describe.each(LANGUAGES)('Given a link to the page in %s, sent in a chat', language => {
  const page = pageIn(language);

  it('Then its preview has the name, a title and a text short enough to be shown whole', () => {
    expect(contentOf(page, 'og:site_name')).toBe('Glissando');
    expect(contentOf(page, 'og:title')).toMatch(/^.{20,65}$/);
    // WhatsApp shows about 80 characters of the text.
    expect(contentOf(page, 'og:description')).toMatch(/^.{20,80}$/);
  });

  it('Then its preview leads to the start of the page in that language', () => {
    expect(contentOf(page, 'og:url')).toBe(`${SITE_URL}/${languagePath(language)}`);
  });

  it('Then its picture has a full address, the size the page says, and a weight every app accepts', () => {
    const picture = readFileSync(join(PUBLIC_DIR, 'preview.jpg'));
    const said = {
      width: Number(contentOf(page, 'og:image:width')),
      height: Number(contentOf(page, 'og:image:height')),
    };

    expect(contentOf(page, 'og:image')).toMatch(`${SITE_URL}/preview.jpg`);
    expect(jpegSize(picture)).toEqual(said);
    expect(said).toEqual({ width: 1200, height: 630 });
    expect(picture.length).toBeLessThan(300_000);
    expect(contentOf(page, 'og:image:alt')).not.toBe('');
  });

  it('Then another picture would have another address, as the apps keep a picture by its address', () => {
    const picture = readFileSync(join(PUBLIC_DIR, 'preview.jpg'));
    const mark = createHash('sha256').update(picture).digest('hex').slice(0, 8);

    expect(contentOf(page, 'og:image')).toBe(`${SITE_URL}/preview.jpg?v=${mark}`);
  });
});

describe('Given the icon for who reads no SVG', () => {
  const page = pageIn(DEFAULT_LANGUAGE);

  it('Then it is a square of the size the page says, with no clear corners, which a phone would paint black', () => {
    const icon = page.querySelector('link[rel="icon"][type="image/png"]');
    const drawn = iconOf(join(PUBLIC_DIR, icon?.getAttribute('href') ?? ''));

    expect(page.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href')).toBe(icon?.getAttribute('href'));
    expect(drawn).toEqual({ size: icon?.getAttribute('sizes'), isOpaque: true });
    expect(drawn.size).toMatch(/^(\d+)x\1$/);
  });
});
