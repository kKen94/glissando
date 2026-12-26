/**
 * Serves the production build the way GitHub Pages serves this repository's site, for the end-to-end tests: the files
 * of `dist/glissando/browser` under `/glissando/`, a page with or without its `.html`, `/glissando` redirected to
 * `/glissando/`, the site's `404.html` with status 404 for any other address under `/glissando/`, and a plain 404
 * outside it.
 *
 * Usage: `node scripts/serve-dist.ts [port]`, after `npm run build`.
 */
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { type ServerResponse, createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';

const ROOT = join(import.meta.dirname, '..', 'dist', 'glissando', 'browser');
const BASE = '/glissando/';
const PORT = Number(process.argv[2] ?? '4310');
const TYPES: Readonly<Record<string, string>> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

const end = (response: ServerResponse, status: number, headers: Record<string, string> = {}): void => {
  response.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', ...headers }).end(`${status}\n`);
};

/** The file a path asks for, or undefined when the path leaves the build folder or names no file. */
const fileFor = async (pathname: string): Promise<string | undefined> => {
  const requested = normalize(join(ROOT, decodeURIComponent(pathname.slice(BASE.length))));
  if (requested !== ROOT && !requested.startsWith(ROOT + sep)) {
    return undefined;
  }
  const info = await stat(requested).catch(() => undefined);
  if (info?.isDirectory()) {
    return (await stat(join(requested, 'index.html')).catch(() => undefined))?.isFile()
      ? join(requested, 'index.html')
      : undefined;
  }
  return info?.isFile() ? requested : undefined;
};

createServer((request, response) => {
  const { pathname } = new URL(request.url ?? '/', 'http://localhost');
  if (pathname === BASE.slice(0, -1)) {
    end(response, 301, { location: BASE });
    return;
  }
  if (!pathname.startsWith(BASE)) {
    end(response, 404);
    return;
  }
  fileFor(pathname)
    .then(async file => {
      const page = file ?? (await fileFor(`${pathname}.html`));
      const served = page ?? (await fileFor(`${BASE}404.html`));
      if (!served) {
        end(response, 404);
        return;
      }
      response.writeHead(page ? 200 : 404, { 'content-type': TYPES[extname(served)] ?? 'application/octet-stream' });
      createReadStream(served).pipe(response);
    })
    .catch(() => end(response, 400));
}).listen(PORT, '127.0.0.1');
