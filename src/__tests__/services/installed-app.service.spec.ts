import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { InstalledAppService } from '@services';

import { forgetMedia, useMedia } from '../_dom';

/** Gives the browser's navigator something jsdom's has not. */
const give = (name: 'serviceWorker' | 'standalone', value: unknown): void => {
  Object.defineProperty(window.navigator, name, { configurable: true, value });
};

/** Has the page keep its copy, in a browser whose service workers do this. */
const keepCopy = async (register: () => Promise<unknown>): Promise<void> => {
  give('serviceWorker', { register });
  await TestBed.inject(InstalledAppService).keepCopy();
};

describe('Given the page that may be an installed app', () => {
  afterEach(() => {
    forgetMedia();
    Reflect.deleteProperty(window.navigator, 'serviceWorker');
    Reflect.deleteProperty(window.navigator, 'standalone');
  });

  it('Then in a browser’s tab nothing is kept on the device', async () => {
    expect.assertions(1);

    const register = vi.fn(() => Promise.resolve());
    useMedia({ fine: true });
    give('standalone', false);
    await keepCopy(register);

    expect(register).not.toHaveBeenCalled();
  });

  it.each([
    ['in a window of its own', (): unknown => useMedia({ standalone: true })],
    ['from an icon an iPhone has from before the manifest', (): void => give('standalone', true)],
  ])('Then as an app, %s, its service worker starts', async (_how, install) => {
    expect.assertions(1);

    const register = vi.fn(() => Promise.resolve());
    install();
    await keepCopy(register);

    expect(register).toHaveBeenCalledExactlyOnceWith('service-worker.js');
  });

  it('Then an app whose browser refuses the service worker, or has none, goes on without it', async () => {
    expect.assertions(2);

    useMedia({ standalone: true });
    await expect(keepCopy(() => Promise.reject(new Error('Refused')))).resolves.toBeUndefined();
    Reflect.deleteProperty(window.navigator, 'serviceWorker');
    await expect(TestBed.inject(InstalledAppService).keepCopy()).resolves.toBeUndefined();
  });
});
