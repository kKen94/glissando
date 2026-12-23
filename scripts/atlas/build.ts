/**
 * Builds the atlas the page downloads: songs chosen from Wikidata and the open radios of ListenBrainz, with their sound
 * from ReccoBeats and what listeners feel with them, as readers estimate it. The readers get the words from LRCLIB, and
 * keep only the ten levels, never the words.
 *
 * Usage: `npm run atlas -- <phase>`, with ATLAS_CACHE naming a folder outside the repository for the answers.
 * - `artists`: the famous artists the atlas starts from, the most linked in Wikidata, Italian first, each with the
 *   genres of its tags on MusicBrainz. Without this phase the atlas comes from the radios of the genres alone.
 * - `fetch`: the songs of the atlas the page uses now, which a new build never loses, and the candidates, from the radios
 *   of the genres and the best known songs of the famous artists; then the sound and the words of the new ones and the
 *   neighbours, side by side. It can stop and start again: what it learned stays in the cache.
 * - `years`: for each chosen recording, the year of the first release MusicBrainz knows of it.
 * - `batches`: the chosen songs with a sound that no reader has rated yet, in groups of 50, for the readers.
 * - `merge`: the atlas, from the cache and the readers' `ratings.json`, into `public/atlas/` and the constant that
 *   names it. It stops, writing nothing, when a file of the cache is missing or the atlas would have no songs.
 */
import { createHash } from 'node:crypto';
import { join } from 'node:path';

import type { SoundFeatures } from '@models';

import { fetchArtistCandidates, fetchArtists } from './artists';
import type { Candidate, Chosen, LyricsState, MergeInput, Rating, SeedArtist } from './atlas-build.model';
import { keptSongs } from './kept';
import { CACHE, readAtlas, readCache, say, writeCache, writeText } from './net';
import { assemble, choose, toRead } from './pick';
import { fetchCandidates, fetchLyrics, fetchMetadata, fetchNeighbours, fetchSound, fetchYears } from './sources';

const ROOT = join(import.meta.dirname, '..', '..');
const BATCH = 50;

/**
 * A file of the cache that a phase cannot do without.
 *
 * @param name The file, in the cache folder.
 * @returns Its content.
 * @throws {Error} When it is not there: a phase that read nothing would write an empty result as if it were right.
 */
const required = <T>(name: string): T => {
  const value = readCache<T | undefined>(name, undefined);
  if (value === undefined) {
    throw new Error(
      `${join(CACHE, name)} is missing: set ATLAS_CACHE to the folder of the cache, and run the phases before this one.`,
    );
  }
  return value;
};

/** Phase `artists`: the famous artists the atlas starts from. */
export const findArtists = async (): Promise<void> => {
  const artists = await fetchArtists();
  if (artists.length === 0) {
    throw new Error('Wikidata or ListenBrainz gave no artist, so nothing is written: try again later.');
  }
  writeCache('artists.json', artists);
  say(`${artists.length} artists, ${artists.filter(artist => artist.italian).length} of them Italian`);
};

/**
 * Phase `fetch`: the songs of the atlas the page uses now and the candidates, the choice, then the sound and the words
 * of the new songs, and the neighbours of every artist.
 */
export const fetchAll = async (): Promise<void> => {
  const kept = keptSongs(readAtlas());
  const fromGenres = await fetchCandidates();
  const fromArtists = await fetchArtistCandidates(readCache<SeedArtist[]>('artists.json', []));
  const found: Candidate[] = [...fromGenres, ...fromArtists];
  writeCache('candidates.json', found);
  say(`${found.length} candidates, ${fromArtists.length} of them famous artists' songs`);
  const metadata = await fetchMetadata(found.map(candidate => candidate.mbid));
  // The songs of the atlas come first: a candidate that is one of them adds only its genres and its codes.
  const chosen = choose([...kept.candidates, ...found], { ...metadata, ...kept.metadata });
  writeCache('chosen.json', chosen);
  const fresh = chosen.filter(song => !(song.mbid in kept.sound));
  say(`${chosen.length} chosen, ${chosen.filter(song => song.italian).length} Italian, ${fresh.length} of them new`);
  const [sound, lyrics, near] = await Promise.all([
    fetchSound(fresh),
    fetchLyrics(fresh),
    fetchNeighbours([...new Set(chosen.map(song => song.artistMbid))]),
  ]);
  const states = Object.values(lyrics);
  say(
    `sound ${Object.keys(sound).length}/${fresh.length}; words ${states.filter(state => state === 'text').length}, ` +
      `instrumental ${states.filter(state => state === 'instrumental').length}; neighbours ${Object.keys(near).length}`,
  );
};

/** Phase `years`: the year of the first release MusicBrainz knows of each chosen recording. */
export const findYears = async (): Promise<void> => {
  const kept = keptSongs(readAtlas());
  const chosen = required<Chosen[]>('chosen.json').filter(song => !(song.mbid in kept.sound));
  const years = await fetchYears(chosen);
  const asked = chosen.filter(song => song.mbid in years).length;
  const dated = chosen.filter(song => typeof years[song.mbid] === 'number').length;
  say(
    `years: ${dated} of ${chosen.length} songs dated by the first release of their recording; ${chosen.length - asked} still to ask`,
  );
};

/** Phase `batches`: the songs no reader has rated yet, in groups, each with the file of its words when they were found. */
export const writeBatches = (): void => {
  const unread = toRead(
    required<Chosen[]>('chosen.json'),
    required<Record<string, SoundFeatures | null>>('sound.json'),
    required<Record<string, LyricsState>>('lyrics.json'),
    readCache<Record<string, Rating>>('ratings.json', {}),
  );
  for (let start = 0; start < unread.length; start += BATCH) {
    const batch = unread.slice(start, start + BATCH).map(({ words, ...song }) => ({
      ...song,
      file: words ? join(CACHE, 'lyrics', `${song.id}.txt`) : null,
    }));
    writeCache(join('batches', `${String(start / BATCH + 1).padStart(3, '0')}.json`), batch);
  }
  say(`${unread.length} songs to read, in ${Math.ceil(unread.length / BATCH)} batches`);
};

/** Phase `merge`: the atlas and the constant that names it. */
export const merge = (): void => {
  const kept = keptSongs(readAtlas());
  const sound = { ...required<Record<string, SoundFeatures | null>>('sound.json'), ...kept.sound };
  const input: MergeInput = {
    chosen: required<Chosen[]>('chosen.json'),
    sound: Object.fromEntries(
      Object.entries(sound).filter((entry): entry is [string, SoundFeatures] => entry[1] !== null),
    ),
    lyrics: { ...required<Record<string, LyricsState>>('lyrics.json'), ...kept.lyrics },
    ratings: { ...kept.ratings, ...required<Record<string, Rating>>('ratings.json') },
    neighbours: required<Record<string, string[]>>('similar.json'),
    years: required<Record<string, number | null>>('years.json'),
  };
  const atlas = assemble(input, new Date().toISOString().slice(0, 10));
  if (atlas.songs.length === 0) {
    throw new Error(`The atlas would have no songs, so nothing is written: check the cache in ${CACHE}.`);
  }
  const version = createHash('sha256').update(JSON.stringify(atlas)).digest('hex').slice(0, 12);
  const text = JSON.stringify({ ...atlas, version });
  writeText(join(ROOT, 'public', 'atlas', `${version}.json`), text);
  writeText(
    join(ROOT, 'src', 'app', 'constants', 'atlas-file.constants.ts'),
    [
      '/**',
      ' * The atlas the page downloads, written by `npm run atlas -- merge`: its name changes with its content, so no cache',
      ' * serves an old atlas after a new build.',
      ' */',
      `export const ATLAS_URL = 'atlas/${version}.json';`,
      '',
    ].join('\n'),
  );
  const read = atlas.songs.filter(song => song.m !== '').length;
  const dated = input.chosen.filter(song => song.mbid in input.sound && typeof input.years[song.mbid] === 'number');
  say(
    `atlas ${version}: ${atlas.songs.length} songs, ${read} rated by a reader, ${dated.length} dated by their ` +
      `first release, ${atlas.artists.length} artists, ${text.length} bytes`,
  );
};

const PHASES: ReadonlyMap<string, () => Promise<void> | void> = new Map([
  ['artists', findArtists],
  ['fetch', fetchAll],
  ['years', findYears],
  ['batches', writeBatches],
  ['merge', merge],
]);

// Only when Node runs this file: a test that imports the phases runs none of them.
if (import.meta.main) {
  const phase = PHASES.get(process.argv[2] ?? '');
  if (phase === undefined) {
    say('Usage: npm run atlas -- artists | fetch | years | batches | merge');
    process.exitCode = 1;
  } else {
    await phase();
  }
}
