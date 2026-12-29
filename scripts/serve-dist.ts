/**
 * Serves the production build the way GitHub Pages serves a site at an address of its own, for the end-to-end tests:
 * the files of `dist/glissando/browser`, a page with or without its `.html`, and the site's `404.html` with status 404
 * for any other address.
 *
 * Usage: `node scripts/serve-dist.ts [port]`, after `npm run build`.
 */
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { type ServerResponse, createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';

const ROOT = join(import.meta.dirname, '..', 'dist', 'glissando', 'browser');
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
  '.xml': 'application/xml',
};

const end = (response: ServerResponse, status: number): void => {
  response.writeHead(status, { 'content-type': 'text/plain; charset=utf-8' }).end(`${status}\n`);
};

/** The file a path asks for, or undefined when the path leaves the build folder or names no file. */
const fileFor = async (pathname: string): Promise<string | undefined> => {
  const requested = normalize(join(ROOT, decodeURIComponent(pathname)));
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
  fileFor(pathname)
    .then(async file => {
      const page = file ?? (await fileFor(`${pathname}.html`));
      const served = page ?? (await fileFor('/404.html'));
      if (!served) {
        end(response, 404);
        return;
      }
      response.writeHead(page ? 200 : 404, { 'content-type': TYPES[extname(served)] ?? 'application/octet-stream' });
      createReadStream(served).pipe(response);
    })
    .catch(() => end(response, 400));
}).listen(PORT, '127.0.0.1');
