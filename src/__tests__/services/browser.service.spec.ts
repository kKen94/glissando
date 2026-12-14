import { webcrypto } from 'node:crypto';
import { DOCUMENT, Injector, runInInjectionContext } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';

import { BrowserService } from '@services';

/** A page at an address, with the parts of `window` the service uses. */
const pageAt = (href: string, view: Readonly<Record<string, unknown>> | null): BrowserService => {
  const location = { href, assign: vi.fn() };
  const document = { location, baseURI: 'https://example.org/glissando/', defaultView: view };
  const injector = Injector.create({ providers: [{ provide: DOCUMENT, useValue: document }] });
  return runInInjectionContext(injector, () => new BrowserService());
};

describe('Given the browser around the page', () => {
  it('Then it reads the address and the root from <base href>', () => {
    const browser = pageAt('https://example.org/glissando/genres?x=1#y', null);

    expect(browser.address().pathname).toBe('/glissando/genres');
    expect(browser.root()).toBe('https://example.org/glissando/');
  });

  it('Then leaving goes to the address, and a new address replaces the history entry', () => {
    const replaceState = vi.fn();
    const browser = pageAt('https://example.org/glissando/', { history: { replaceState } });

    browser.leave('https://accounts.example.org/');
    browser.replaceAddress('https://example.org/glissando/connect');

    expect(replaceState).toHaveBeenCalledWith(null, '', 'https://example.org/glissando/connect');
  });

  it('Then without a window, the address is only not replaced', () => {
    expect(() => pageAt('https://example.org/glissando/', null).replaceAddress('/x')).not.toThrow();
  });

  it('Then the random bytes and the digest come from Web Crypto', async () => {
    expect.assertions(3);

    // jsdom's own crypto has no `subtle`: Node's Web Crypto stands in for the browser's.
    const browser = pageAt('https://example.org/', { crypto: webcrypto });

    expect(browser.randomBytes(16)).toHaveLength(16);
    const digest = await browser.sha256('abc');
    expect(digest).toHaveLength(32);
    expect(Buffer.from(digest).toString('hex')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('Then a browser without Web Crypto says so', () => {
    expect(() => pageAt('https://example.org/', {}).randomBytes(1)).toThrow('Web Crypto');
  });
});
