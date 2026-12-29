import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SERVICE_WORKER_URL } from '@constants';

import { type InstalledApp, type Network, type Release, installApp, siteOf } from './_installed-app';
import { APP_URL, INSTALLED_RELEASE, NEXT_RELEASE, NOT_THERE, THIRD_RELEASE } from './mocks/installed-app.mock';

/** A network where every request gets the same answer. */
const always =
  (body: string, status = 200): Network =>
  () =>
    Promise.resolve(new Response(body, { status }));

const lost: Network = () => Promise.reject(new TypeError('Failed to fetch'));

const never: Network = () => new Promise(() => undefined);

/** Has a release come down in part: everything of it but its songs, the last to come. */
const comeInPart = async (app: InstalledApp, release: Release): Promise<boolean> => {
  const site = await siteOf(release);
  app.setNetwork(file => (file.startsWith('atlas/') ? lost(file) : site(file)));
  return app.update();
};

/** What an app that opens gets, one thing after the other as a page asks for them. */
const opened = async (app: InstalledApp, script: string, songs: string): Promise<string[]> => [
  await app.open('feel'),
  await app.load(script),
  await app.ask('i18n/it.json?enforceLoading=1798490000000'),
  await app.ask(songs),
];

describe('Given the page installed as an app, with its service worker', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe.each([
    ['its copy is whole', () => installApp()],
    [
      'its copy is whole, and the next release has come down in part',
      async (): Promise<InstalledApp> => {
        const app = await installApp();
        await comeInPart(app, NEXT_RELEASE);
        return app;
      },
    ],
    [
      'the browser has stopped the worker after that',
      async (): Promise<InstalledApp> => {
        const app = await installApp();
        await comeInPart(app, NEXT_RELEASE);
        app.stop();
        return app;
      },
    ],
  ])('When %s', (_what, install) => {
    it.each([
      ['no network', lost],
      ['a network that never answers', never],
      ['a site that is away', always('Bad Gateway', 502)],
      ['a site with nothing at that address', always(NOT_THERE, 404)],
      ['a Wi-Fi that answers everything with its own page', always('<h1>Log in to the Wi-Fi</h1>')],
    ] satisfies [string, Network][])(
      'Then with %s, the app opens from the device with its texts and its songs',
      async (_trouble, network) => {
        expect.assertions(1);

        const app = await install();
        app.setNetwork(network);

        await expect(opened(app, 'main-1.js', 'atlas/a1/0.json')).resolves.toEqual(Object.values(INSTALLED_RELEASE));
      },
    );

    it('Then the app opens from the device at any of its addresses, as when Spotify sends a person back', async () => {
      expect.assertions(2);

      const app = await install();
      app.setNetwork(lost);

      await expect(app.open('')).resolves.toBe(INSTALLED_RELEASE['index.html']);
      await expect(app.open('?code=abc&state=xyz')).resolves.toBe(INSTALLED_RELEASE['index.html']);
    });

    it('Then a file that is not on the device is the network’s to give, never the page in its place', async () => {
      expect.assertions(4);

      const app = await install();
      app.setNetwork(always('a picture'));

      await expect(app.load('preview.jpg')).resolves.toBe('a picture');
      await expect(app.load('preview')).resolves.toBe('a picture');
      await expect(app.open('preview.jpg')).resolves.toBe('a picture');
      app.setNetwork(lost);
      await expect(app.load('preview.jpg')).resolves.toBe('');
    });

    it('Then what the page asks of other sites is left to the browser', async () => {
      expect.assertions(2);

      const app = await install();

      expect(app.leaves('https://api.spotify.com/v1/me')).toBe(true);
      expect(app.leaves(`${APP_URL}i18n/it.json`)).toBe(false);
    });

    it('Then another release opens once it has come down whole, all of it', async () => {
      expect.assertions(2);

      const app = await install();
      app.setNetwork(await siteOf(NEXT_RELEASE));

      await expect(app.update()).resolves.toBe(true);
      app.setNetwork(lost);
      await expect(opened(app, 'main-2.js', 'atlas/b2/0.json')).resolves.toEqual(Object.values(NEXT_RELEASE));
    });

    it.each([
      ['a site with nothing at that address', always(NOT_THERE, 404)],
      ['a site that is away', always('Bad Gateway', 502)],
      ['a Wi-Fi that answers everything with its own page', always('<h1>Log in to the Wi-Fi</h1>')],
    ])('Then %s, asked for another release, leaves the app on the device', async (_trouble, network) => {
      expect.assertions(3);

      const app = await install();
      app.setNetwork(network);

      await expect(app.update()).resolves.toBe(false);
      expect(app.isInstalled()).toBe(true);
      app.setNetwork(lost);
      await expect(opened(app, 'main-1.js', 'atlas/a1/0.json')).resolves.toEqual(Object.values(INSTALLED_RELEASE));
    });

    it('Then with caches that fail, the app opens from the network', async () => {
      expect.assertions(1);

      const app = await install();
      app.setCaches(lost);
      app.setNetwork(file => Promise.resolve(new Response(`${file} of the site`)));

      await expect(opened(app, 'main-1.js', 'atlas/a1/0.json')).resolves.toEqual([
        'feel of the site',
        'main-1.js of the site',
        'i18n/it.json of the site',
        'atlas/a1/0.json of the site',
      ]);
    });
  });

  it('Then it keeps no service worker: the browser looks after them itself', async () => {
    expect.assertions(1);

    const workers = [SERVICE_WORKER_URL, 'ngsw-worker.js', 'safety-worker.js', 'worker-basic.min.js'];
    const site = await siteOf({ ...INSTALLED_RELEASE, ...Object.fromEntries(workers.map(name => [name, 'a worker'])) });
    const list = (await (await site('ngsw.json')).json()) as { hashTable: Record<string, string> };

    expect(Object.keys(list.hashTable).sort()).toEqual(
      Object.keys(INSTALLED_RELEASE)
        .map(file => new URL(file, APP_URL).pathname)
        .sort(),
    );
  });

  it('Then with several releases on the device, the one that opens is the last one whole', async () => {
    expect.assertions(3);

    const app = await installApp();
    app.setNetwork(await siteOf(NEXT_RELEASE));

    await expect(app.update()).resolves.toBe(true);
    const site = await siteOf(THIRD_RELEASE);
    app.setNetwork(file => (file === 'main-3.js' ? lost(file) : site(file)));
    await expect(app.update()).resolves.toBe(false);
    app.setNetwork(lost);
    await expect(opened(app, 'main-2.js', 'atlas/b2/0.json')).resolves.toEqual(Object.values(NEXT_RELEASE));
  });

  it('Then a first copy that has come in part leaves the rest to the network, and is made whole at the next start', async () => {
    expect.assertions(3);

    const site = await siteOf(INSTALLED_RELEASE);
    const app = await installApp(file => (file.startsWith('atlas/') ? lost(file) : site(file)));
    app.setNetwork(always('the songs of the site'));

    await expect(app.ask('atlas/a1/0.json')).resolves.toBe('the songs of the site');
    app.stop();
    app.setNetwork(site);
    await app.open('');
    app.setNetwork(lost);
    await expect(app.ask('atlas/a1/0.json')).resolves.toBe(INSTALLED_RELEASE['atlas/a1/0.json']);
    await expect(app.open('feel')).resolves.toBe(INSTALLED_RELEASE['index.html']);
  });
});
