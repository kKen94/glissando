import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { DEFAULT_LANGUAGE } from '@constants';

import { SITE_URL } from '../../scripts/pages/site-url.constants';
import { pageIn } from './_page';
import { PUBLIC_DIR } from './_paths';
import { iconOf } from './_png';

/** The part of a manifest the tests read. */
interface Manifest {
  readonly name: string;
  readonly short_name: string;
  readonly description: string;
  readonly display: string;
  readonly id: string;
  readonly start_url: string;
  readonly scope: string;
  readonly icons: readonly { src: string; sizes: string; type: string; purpose?: string }[];
}

const page = pageIn(DEFAULT_LANGUAGE);

const addressOf = (rel: string): string => page.querySelector(`link[rel="${rel}"]`)?.getAttribute('href') ?? '';

const manifest = JSON.parse(readFileSync(join(PUBLIC_DIR, addressOf('manifest')), 'utf8')) as Manifest;

describe('Given the card of the app, which a phone reads to install it', () => {
  it('Then it says what the page says of itself', () => {
    expect(page.title.startsWith(manifest.name)).toBe(true);
    expect(manifest.short_name).toBe(manifest.name);
    expect(page.querySelector('meta[name="description"]')?.getAttribute('content')).toBe(manifest.description);
  });

  it('Then the app opens at the start of the page, in a window of its own, and stays in it on every screen', () => {
    const card = `${SITE_URL}/${addressOf('manifest')}`;

    expect(manifest.display).toBe('standalone');
    expect([manifest.id, manifest.start_url, manifest.scope].map(address => new URL(address, card).pathname)).toEqual([
      '/',
      '/',
      '/',
    ]);
  });

  it('Then its icons are there, of the size it says and with no clear corners', () => {
    const drawn = manifest.icons.map(({ src }) => iconOf(join(PUBLIC_DIR, src)));

    expect(drawn).toEqual(manifest.icons.map(({ sizes }) => ({ size: sizes, isOpaque: true })));
    expect(manifest.icons.map(({ sizes, purpose }) => `${sizes} ${purpose ?? 'any'}`)).toEqual([
      '192x192 any',
      '512x512 any',
      '512x512 maskable',
    ]);
  });

  it('Then an iPhone, which has a link of its own for the icon, shows the same one', () => {
    expect(addressOf('apple-touch-icon')).toBe(manifest.icons[0]?.src);
  });
});
