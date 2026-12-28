import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createContext, runInContext } from 'node:vm';

import { type Config, type Filesystem, Generator } from '@angular/service-worker/config';

import { ATLAS_FOLDER, SERVICE_WORKER_URL } from '@constants';

import { ANGULAR_WORKER_FILE, PUBLIC_DIR, WORKER_CONFIG_FILE } from './_paths';
import { FakeCaches, WorkerRequest } from './_worker-caches';
import { APP_URL, INSTALLED_RELEASE, NOT_THERE } from './mocks/installed-app.mock';

/** What the network does with a request for this file, by its address from the page's root. */
export type Network = (file: string) => Promise<Response>;

/** The files of a release, by name. */
export type Release = Readonly<Record<string, string>>;

/** What the browser tells a service worker of a request. */
interface FakeRequest {
  readonly url: string;
  readonly mode: 'navigate' | 'cors';
  readonly destination: 'document' | 'script' | '';
  /** What it would take as an answer. */
  readonly accept: string;
}

/** The page installed as an app, with its service worker running: what a screen or a file gets. */
export interface InstalledApp {
  /** Opens a screen of the app from scratch. */
  open(address: string): Promise<string>;
  /** Loads a file the page on show is made of, such as its script. */
  load(file: string): Promise<string>;
  /** Asks for something from the page on show, as Angular's HttpClient does. */
  ask(address: string): Promise<string>;
  /** Whether the worker leaves a request of the page to the browser. */
  leaves(url: string): boolean;
  /** Looks for another release; whether it has come down whole. */
  update(): Promise<boolean>;
  /** Stops the worker, as the browser does when it has nothing to do: it starts again at the next request. */
  stop(): void;
  /** Whether the app is still on the device. */
  isInstalled(): boolean;
  /** From now on the network does this. */
  setNetwork(network: Network): void;
  /** From now on the browser's caches do this, whatever they are asked for. */
  setCaches(answer: Network): void;
}

/** A file by its address from the page's root, without what follows a `?`. */
const fileOf = (url: string): string => new URL(url).pathname.replace(new URL(APP_URL).pathname, '');

/** A page of the app that is open, for its service worker. */
class FakeClient {
  /** What the worker has told it. */
  readonly told: { type: string; result?: boolean }[] = [];

  postMessage(message: { type: string; result?: boolean }): void {
    this.told.push(message);
  }
}

/**
 * GitHub with a release: it gives the files, their list as the build writes it from ngsw-config.json, and a 404 at any
 * other address.
 *
 * @param files The files of the release.
 * @returns The network with GitHub at its end.
 */
export const siteOf = async (files: Release): Promise<Network> => {
  const contentOf = (path: string): string => files[path.slice(1)] ?? '';
  const build: Filesystem = {
    list: () => Promise.resolve(Object.keys(files).map(file => `/${file}`)),
    read: path => Promise.resolve(contentOf(path)),
    hash: path => Promise.resolve(createHash('sha1').update(contentOf(path)).digest('hex')),
    write: () => Promise.resolve(),
  };
  // The folders of the songs have invented names here.
  const config = JSON.parse(readFileSync(WORKER_CONFIG_FILE, 'utf8').replace(ATLAS_FOLDER, 'atlas/*')) as Config;
  const list = JSON.stringify(await new Generator(build, new URL(APP_URL).pathname).process(config));
  return file => {
    const content = file === 'ngsw.json' ? list : files[file];
    return Promise.resolve(new Response(content ?? NOT_THERE, { status: content === undefined ? 404 : 200 }));
  };
};

/** What a worker listens to, by event. */
type Listeners = Map<string, ((event: object) => void)[]>;

/** Starts the service worker the page registers, as the browser does: ours, which starts Angular's. */
const startWorker = (caches: FakeCaches, page: FakeClient, network: Network, unregister: () => void): Listeners => {
  const listeners: Listeners = new Map();
  const scope = createContext({
    Client: FakeClient,
    Headers,
    Request: WorkerRequest,
    Response,
    URL,
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
    registration: { scope: APP_URL, unregister: () => Promise.resolve(unregister()) },
    clients: { get: () => Promise.resolve(undefined), matchAll: () => Promise.resolve([page]) },
    caches,
    addEventListener: (type: string, listener: (event: object) => void) =>
      listeners.set(type, [...(listeners.get(type) ?? []), listener]),
    fetch: (request: Request) => network(fileOf(request.url)),
    importScripts: () => runInContext(readFileSync(ANGULAR_WORKER_FILE, 'utf8'), scope) as unknown,
  });
  scope['self'] = scope;
  runInContext(readFileSync(join(PUBLIC_DIR, SERVICE_WORKER_URL), 'utf8'), scope);
  return listeners;
};

/**
 * Installs the app and opens it once.
 *
 * @param first What the network does meanwhile: when nothing is said, it gives the whole first release.
 * @returns The app.
 */
export const installApp = async (first?: Network): Promise<InstalledApp> => {
  let network = first ?? (await siteOf(INSTALLED_RELEASE));
  let isInstalled = true;
  let pages = 0;
  let updates = 0;
  let worker: Listeners | undefined;
  const caches = new FakeCaches();
  const page = new FakeClient();

  const tell = (type: string, event: object): void => {
    worker ??= startWorker(
      caches,
      page,
      file => network(file),
      () => {
        isInstalled = false;
      },
    );
    let isStopped = false;
    const stopImmediatePropagation = (): void => {
      isStopped = true;
    };
    worker.get(type)?.forEach(listener => {
      if (!isStopped) {
        listener({ ...event, stopImmediatePropagation });
      }
    });
  };

  /** What the worker answers, if it does. */
  const answerTo = ({ accept, ...request }: FakeRequest): Promise<Response> | undefined => {
    let answer: Promise<Response> | undefined;
    const opens = request.mode === 'navigate';
    tell('fetch', {
      request: { ...request, method: 'GET', headers: new Headers({ accept }) },
      clientId: opens ? '' : `page ${pages}`,
      resultingClientId: opens ? `page ${pages}` : '',
      respondWith: (given: Promise<Response>): void => {
        answer = given;
      },
      waitUntil: () => undefined,
    });
    return answer;
  };

  const textOf = async (address: string, how: Omit<FakeRequest, 'url'>): Promise<string> => {
    const url = new URL(address, APP_URL).href;
    // What the worker leaves alone, the browser asks the network by itself.
    return (await (answerTo({ url, ...how }) ?? network(fileOf(url)))).text();
  };

  const app: InstalledApp = {
    open: address => {
      pages += 1;
      return textOf(address, { mode: 'navigate', destination: 'document', accept: 'text/html' });
    },
    load: file => textOf(file, { mode: 'cors', destination: 'script', accept: '*/*' }),
    ask: address => textOf(address, { mode: 'cors', destination: '', accept: 'application/json' }),
    leaves: url => answerTo({ url, mode: 'cors', destination: '', accept: 'application/json' }) === undefined,
    update: async () => {
      updates += 1;
      page.told.length = 0;
      await new Promise<void>(done => {
        tell('message', {
          data: { action: 'CHECK_FOR_UPDATES', nonce: updates },
          source: page,
          waitUntil: (work: Promise<void>) => void work.then(done),
        });
      });
      return page.told.some(({ type, result }) => type === 'OPERATION_COMPLETED' && result === true);
    },
    stop: () => {
      worker = undefined;
    },
    isInstalled: () => isInstalled,
    setNetwork: next => {
      network = next;
    },
    setCaches: answer => {
      caches.setTrouble(answer);
    },
  };
  await app.open('');
  return app;
};
