import { APP_URL } from './mocks/installed-app.mock';

/** A request with its address worked out from the app's, as a service worker does: Node has none to start from. */
export class WorkerRequest extends Request {
  constructor(input: string | Request, init?: RequestInit) {
    super(typeof input === 'string' ? new URL(input, APP_URL) : input, init);
  }
}

/** What a cache does in place of looking, for the address asked. */
type Trouble = (url: string) => Promise<Response>;

/** One of the browser's caches: it compares whole addresses, unless told to leave out what follows the `?`. */
class FakeCache {
  trouble?: Trouble;
  private readonly answers = new Map<string, Response>();

  match(request: { url: string }, { ignoreSearch = false } = {}): Promise<Response | undefined> {
    if (this.trouble) {
      return this.trouble(request.url);
    }
    const address = (url: string): string => (ignoreSearch ? (url.split('?')[0] ?? url) : url);
    const kept = [...this.answers].find(([url]) => address(url) === address(request.url));
    return Promise.resolve(kept?.[1].clone());
  }

  put(request: Request, answer: Response): Promise<void> {
    this.answers.set(request.url, answer);
    return Promise.resolve();
  }

  keys(): Promise<Request[]> {
    return Promise.resolve([...this.answers.keys()].map(url => new Request(url)));
  }
}

/** The caches of a browser, by name: they outlive the service worker that fills them. */
export class FakeCaches {
  private readonly byName = new Map<string, FakeCache>();

  open(name: string): Promise<FakeCache> {
    const cache = this.byName.get(name) ?? new FakeCache();
    this.byName.set(name, cache);
    return Promise.resolve(cache);
  }

  keys(): Promise<string[]> {
    return Promise.resolve([...this.byName.keys()]);
  }

  delete(name: string): Promise<boolean> {
    return Promise.resolve(this.byName.delete(name));
  }

  async match(
    request: string | { url: string },
    { cacheName, ...how }: { cacheName?: string; ignoreSearch?: boolean } = {},
  ): Promise<Response | undefined> {
    const wanted = typeof request === 'string' ? new WorkerRequest(request) : request;
    const among = [...this.byName].filter(([name]) => name === (cacheName ?? name));
    const kept = await Promise.all(among.map(([, cache]) => cache.match(wanted, how)));
    return kept.find(Boolean);
  }

  /** From now on every cache does this, whatever it is asked for. */
  setTrouble(trouble: Trouble): void {
    this.byName.forEach(cache => {
      cache.trouble = trouble;
    });
  }
}
