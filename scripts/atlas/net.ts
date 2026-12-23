/**
 * The network and the cache of the script that builds the atlas. Every request names a generic client, waits its turn
 * on its host, and is tried again after a 429 or a 5xx of a gateway; the answers are kept in the cache folder, so a
 * phase that stops can start again where it was.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

import { ATLAS_FOLDER } from '@constants';
import type { AtlasIndexFile, AtlasPieceFile } from '@models';

import type { AtlasFiles } from './atlas-build.model';

/** A generic client name: no project, no person. */
const USER_AGENT = 'music-mood-atlas/1.0';
const TIMEOUT_MS = 20_000;
const TRIES = 5;
const RETRY_STATUS = new Set([429, 502, 503, 504]);

/** The cache folder: ATLAS_CACHE, or `.atlas-cache` in the repository, which git ignores. */
export const CACHE = process.env['ATLAS_CACHE'] ?? join(import.meta.dirname, '..', '..', '.atlas-cache');

const turns = new Map<string, number>();

const sleep = (ms: number): Promise<void> => new Promise(done => setTimeout(done, ms));

/** Writes a line on the terminal. */
export const say = (line: string): void => {
  process.stdout.write(`${new Date().toISOString().slice(11, 19)} ${line}\n`);
};

/**
 * A request that answers JSON, at most one every `gapMs` on the same host, waiting `timeoutMs` at most for each answer: a
 * GET, or a POST of the `body` when there is one. The `headers`, such as a token, are only sent: a message names the
 * address alone.
 *
 * @returns The answer, or null for a 404 and for an empty one.
 * @throws On a timeout, at once, and on any other failure after the last try.
 */
export const getJson = async <T>(
  url: string,
  gapMs: number,
  timeoutMs = TIMEOUT_MS,
  headers: Readonly<Record<string, string>> = {},
  body?: unknown,
): Promise<T | null> => {
  const host = new URL(url).host;
  for (let attempt = 1; ; attempt += 1) {
    // The turn is taken before the wait, so requests made side by side keep the pace too.
    const turn = Math.max(Date.now(), turns.get(host) ?? 0);
    turns.set(host, turn + gapMs);
    await sleep(Math.max(0, turn - Date.now()));
    let retryAfter = 0;
    try {
      const response = await fetch(url, {
        method: body === undefined ? 'GET' : 'POST',
        headers: {
          ...headers,
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          'User-Agent': USER_AGENT,
          Accept: 'application/json',
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.status === 404 || response.status === 204) {
        return null;
      }
      if (response.ok) {
        return (await response.json()) as T;
      }
      if (!RETRY_STATUS.has(response.status) || attempt === TRIES) {
        throw new Error(`${response.status} for ${url}`);
      }
      retryAfter = Number(response.headers.get('retry-after') ?? '0');
    } catch (error) {
      const timeout = error instanceof Error && error.name === 'TimeoutError';
      const http = error instanceof Error && error.message.includes(' for ');
      if (timeout || http || attempt === TRIES) {
        throw error;
      }
    }
    await sleep(retryAfter > 0 ? retryAfter * 1000 : 3000 * attempt);
  }
};

/**
 * The ListenBrainz user token of whoever builds the atlas: LISTENBRAINZ_TOKEN, or the file named by
 * LISTENBRAINZ_TOKEN_FILE, by default `~/.config/glissando/listenbrainz-token`, which is outside the repository.
 *
 * @returns The token, or null when there is none.
 */
export const listenBrainzToken = (): string | null => {
  const fromEnvironment = process.env['LISTENBRAINZ_TOKEN']?.trim() ?? '';
  if (fromEnvironment !== '') {
    return fromEnvironment;
  }
  const path = process.env['LISTENBRAINZ_TOKEN_FILE'] ?? join(homedir(), '.config', 'glissando', 'listenbrainz-token');
  const fromFile = existsSync(path) ? readFileSync(path, 'utf8').trim() : '';
  return fromFile === '' ? null : fromFile;
};

/** The atlas the page uses now, from the repository. */
export const readAtlas = (): AtlasFiles => {
  const read = <T>(name: string): T =>
    JSON.parse(
      readFileSync(join(import.meta.dirname, '..', '..', 'public', ATLAS_FOLDER, `${name}.json`), 'utf8'),
    ) as T;
  const index = read<AtlasIndexFile>('index');
  return { index, pieces: index.pieces.map((_, place) => read<AtlasPieceFile>(String(place))) };
};

/** A file of the cache as JSON, or the fallback when it is not there yet. */
export const readCache = <T>(name: string, fallback: T): T => {
  const path = join(CACHE, name);
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as T) : fallback;
};

/** Saves a file of the cache as JSON. */
export const writeCache = (name: string, value: unknown): void => {
  writeText(join(CACHE, name), JSON.stringify(value));
};

/** A text file of the cache; '' when it is not there. */
export const readText = (name: string): string => {
  const path = join(CACHE, name);
  return existsSync(path) ? readFileSync(path, 'utf8') : '';
};

/** Writes a text file, with its folders. */
export const writeText = (path: string, text: string): void => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};
