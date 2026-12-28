/**
 * Builds the atlas the page downloads: the songs people listen to most, from ListenBrainz and Wikidata, with their sound
 * from ReccoBeats and what listeners feel with them, as readers estimate it from the title, the artist, the genres and
 * the sound.
 *
 * Usage: `npm run atlas -- <phase>`, with ATLAS_CACHE naming a folder outside the repository for the answers. Every phase
 * can stop and start again: what it learned stays in the cache.
 * - `artists`: the artists people listen to most, more of the Italian ones, each with its genres. It needs a user token
 *   of ListenBrainz: see `listenBrainzToken`.
 * - `fetch`: the songs of the atlas the page uses now, which a new build never loses, and those of the artists, with
 *   their sound and the artists people listen to with each. It needs the token too.
 * - `words`: the words of the new songs on LRCLIB, the most listened first, to tell the language and what is
 *   instrumental. They stay in the cache; a song whose words were not asked takes the language its reader says.
 * - `years`: for each new recording, the year of the first release MusicBrainz knows of it.
 * - `batches`: the new songs with a sound that no reader has rated yet and the Italian artists whose genres none has told,
 *   a line each, in files, and the id of each key.
 * - `merge`: the atlas, from the cache and the readers' `ratings.json` and `artist-genres.json`, cut in pieces, into a
 *   folder of `public/atlas/`, named in a constant and in the list of what the installed app keeps. It stops, writing
 *   nothing, when a file of the cache is missing or the atlas would have no songs. The atlas published before stays there
 *   until the next one, as a page open since then still asks for its pieces; the older ones can go.
 * - `listeners`: what public listeners of ListenBrainz play, for the map of the artists. It needs the token too.
 * - `map`: the map of the artists, next to the atlas the page uses now. A new atlas needs its own, or the page goes on
 *   without knowing which artists are close to a person's.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { ATLAS_FOLDER, ATLAS_PLAN } from '@constants';
import type { SoundFeatures } from '@models';

import { fetchArtists, fetchCandidates } from './artists';
import type {
  ArtistReading,
  AtlasFiles,
  Chosen,
  ListenersFound,
  LyricsState,
  MergeInput,
  Rating,
  SeedArtist,
} from './atlas-build.model';
import { keptSongs } from './kept';
import { fetchListeners } from './listeners';
import { mapOf } from './map';
import { CACHE, readAtlas, readCache, readText, say, writeCache, writeText } from './net';
import { assemble, choose } from './pick';
import { cutAtlas } from './pieces';
import { artistsToRead, songsToRead, withReadings } from './readers';
import { chunks, fetchLyrics, fetchMetadata, fetchNeighbours, fetchSound, fetchYears } from './sources';
import { languageOf } from './words';

const ROOT = join(import.meta.dirname, '..', '..');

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

/** Phase `artists`: the artists the atlas takes songs from. */
export const findArtists = async (): Promise<void> => {
  const artists = await fetchArtists();
  if (artists.length === 0) {
    throw new Error('Wikidata or ListenBrainz gave no artist, so nothing is written: try again later.');
  }
  writeCache('artists.json', artists);
  say(`${artists.length} artists, ${artists.filter(artist => artist.italian).length} of them Italian`);
};

/** The chosen songs that are not in the atlas the page uses now. */
const newSongs = (): Chosen[] => {
  const kept = keptSongs(readAtlas());
  return required<Chosen[]>('chosen.json').filter(song => !(song.mbid in kept.sound));
};

/**
 * Phase `fetch`: the songs of the atlas the page uses now and those of the artists, then the sound of the new ones and
 * the neighbours of every artist.
 */
export const fetchAll = async (): Promise<void> => {
  const kept = keptSongs(readAtlas());
  const artists = required<SeedArtist[]>('artists.json');
  const candidates = await fetchCandidates(artists, kept);
  const metadata = await fetchMetadata(candidates.map(({ mbid }) => mbid).filter(mbid => !(mbid in kept.metadata)));
  // The songs of the atlas come first: a candidate that is one of them adds only its genres and its codes.
  const chosen = choose(candidates, { ...metadata, ...kept.metadata });
  writeCache('chosen.json', chosen);
  const fresh = chosen.filter(song => !(song.mbid in kept.sound));
  say(`${chosen.length} chosen, ${chosen.filter(song => song.italian).length} Italian, ${fresh.length} of them new`);
  const [sound, near] = await Promise.all([
    fetchSound(fresh, new Set(artists.filter(({ rare }) => rare).map(({ mbid }) => mbid))),
    fetchNeighbours([...new Set(chosen.map(song => song.artistMbid))]),
  ]);
  say(`sound ${Object.keys(sound).length}/${fresh.length}; neighbours ${Object.keys(near).length}`);
};

/** Phase `words`: the words of the new songs with a sound, the most listened first. */
export const findWords = async (): Promise<void> => {
  const sound = required<Record<string, SoundFeatures | null>>('sound.json');
  const songs = newSongs().filter(song => (sound[song.mbid] ?? null) !== null);
  const states = Object.values(await fetchLyrics([...songs].sort((a, b) => b.listens - a.listens)));
  say(
    `words ${states.filter(state => state === 'text').length}, ` +
      `instrumental ${states.filter(state => state === 'instrumental').length} of ${songs.length}`,
  );
};

/** Phase `years`: the year of the first release MusicBrainz knows of each new recording. */
export const findYears = async (): Promise<void> => {
  const songs = newSongs();
  const years = await fetchYears(songs);
  const asked = songs.filter(song => song.mbid in years).length;
  const dated = songs.filter(song => typeof years[song.mbid] === 'number').length;
  say(
    `years: ${dated} of ${songs.length} songs dated by the first release of their recording; ${songs.length - asked} still to ask`,
  );
};

/**
 * Phase `batches`: the songs no reader has rated yet, in groups for a reader each, a few files a group; and the Italian
 * artists whose genres none has told.
 */
export const writeBatches = (): void => {
  const chosen = required<Chosen[]>('chosen.json');
  const { keys, lines } = songsToRead(
    chosen,
    required<Record<string, SoundFeatures | null>>('sound.json'),
    readCache<Record<string, Rating>>('ratings.json', {}),
  );
  const { songs, file } = ATLAS_PLAN.readers;
  const groups = chunks(lines, songs);
  groups.forEach((group, place) =>
    chunks(group, file).forEach((part, index) => {
      const name = `${String(place + 1).padStart(3, '0')}-${index + 1}.txt`;
      writeText(join(CACHE, 'batches', name), `${part.join('\n')}\n`);
    }),
  );
  writeCache(join('batches', 'keys.json'), keys);
  const artists = artistsToRead(
    required<SeedArtist[]>('artists.json'),
    chosen,
    readCache<Record<string, ArtistReading>>('artist-genres.json', {}),
  );
  chunks(artists.lines, ATLAS_PLAN.readers.artists).forEach((part, index) =>
    writeText(join(CACHE, 'batches', `artists-${index + 1}.txt`), `${part.join('\n')}\n`),
  );
  writeCache(join('batches', 'artist-keys.json'), artists.keys);
  say(`${lines.length} songs to read, for ${groups.length} readers, and ${artists.lines.length} artists`);
};

/**
 * Writes the atlas where the page finds it: a folder named by its content, with the index and a file for each piece, the
 * constant that names the folder, and its name in what the installed app keeps: this atlas alone, not the one before.
 *
 * @param atlas The index and the pieces.
 * @returns The version, which names the folder.
 */
export const writeAtlas = ({ index, pieces }: AtlasFiles): string => {
  const version = createHash('sha256').update(JSON.stringify({ index, pieces })).digest('hex').slice(0, 12);
  const folder = join(ROOT, 'public', 'atlas', version);
  writeText(join(folder, 'index.json'), JSON.stringify({ ...index, version }));
  pieces.forEach((piece, place) => writeText(join(folder, `${place}.json`), JSON.stringify(piece)));
  writeText(
    join(ROOT, 'src', 'app', 'constants', 'atlas-file.constants.ts'),
    [
      '/**',
      ' * The folder of the atlas the page downloads, written by `npm run atlas -- merge`: its name changes with its content, so',
      ' * no cache serves an old atlas after a new build.',
      ' */',
      `export const ATLAS_FOLDER = 'atlas/${version}';`,
      '',
    ].join('\n'),
  );
  const kept = join(ROOT, 'ngsw-config.json');
  writeText(kept, readFileSync(kept, 'utf8').replace(ATLAS_FOLDER, `atlas/${version}`));
  return version;
};

/** The language of the songs whose words were found and tell it. */
const languagesOf = (
  chosen: readonly Chosen[],
  lyrics: Readonly<Record<string, LyricsState>>,
): Record<string, string> =>
  Object.fromEntries(
    chosen
      .filter(({ mbid }) => lyrics[mbid] === 'text')
      .map(({ mbid }): [string, string] => [mbid, languageOf(readText(join('lyrics', `${mbid}.txt`)))])
      .filter(([, language]) => language !== ''),
  );

/** Phase `merge`: the atlas and the constant that names it. */
export const merge = (): void => {
  const kept = keptSongs(readAtlas());
  const told = readCache<Record<string, ArtistReading>>('artist-genres.json', {});
  const chosen = required<Chosen[]>('chosen.json').filter(song => told[song.artistMbid]?.out !== true);
  // The cache may know the words of a song the atlas already had.
  const lyrics = { ...kept.lyrics, ...required<Record<string, LyricsState>>('lyrics.json') };
  const sound = { ...required<Record<string, SoundFeatures | null>>('sound.json'), ...kept.sound };
  const artists = withReadings(required<SeedArtist[]>('artists.json'), told);
  const input: MergeInput = {
    chosen,
    artists: { ...kept.artists, ...Object.fromEntries(artists.map(artist => [artist.mbid, artist])) },
    sound: Object.fromEntries(
      Object.entries(sound).filter((entry): entry is [string, SoundFeatures] => entry[1] !== null),
    ),
    lyrics,
    languages: languagesOf(chosen, lyrics),
    ratings: { ...kept.ratings, ...required<Record<string, Rating>>('ratings.json') },
    neighbours: required<Record<string, string[]>>('similar.json'),
    years: required<Record<string, number | null>>('years.json'),
  };
  const all = assemble(input);
  if (all.length === 0) {
    throw new Error(`The atlas would have no songs, so nothing is written: check the cache in ${CACHE}.`);
  }
  const atlas = cutAtlas(all, new Date().toISOString().slice(0, 10));
  const songs = all.flatMap(artist => artist.songs);
  say(
    `atlas ${writeAtlas(atlas)}: ${songs.length} songs, ${songs.filter(song => song.levels !== '').length} rated by a ` +
      `reader, ${songs.filter(song => song.year !== null).length} with a year, ${all.length} artists, ` +
      `${atlas.pieces.length} pieces`,
  );
};

/** Phase `listeners`: the people whose listening places the artists on the map. */
export const findListeners = async (): Promise<void> => {
  await fetchListeners(readAtlas());
};

/** Phase `map`: the map of the artists of the atlas the page uses now. */
export const writeMap = (): void => {
  const { people } = required<ListenersFound>('listeners.json');
  const atlas = readAtlas();
  const map = mapOf(
    atlas,
    people.map(({ a }) => a),
    required<Record<string, string[]>>('similar.json'),
  );
  writeText(join(ROOT, 'public', ATLAS_FOLDER, 'map.json'), JSON.stringify(map));
  say(`map: ${atlas.index.artists.n.length} artists, ${map.d} numbers each, from ${people.length} listeners`);
};

const PHASES: ReadonlyMap<string, () => Promise<void> | void> = new Map([
  ['artists', findArtists],
  ['fetch', fetchAll],
  ['words', findWords],
  ['years', findYears],
  ['batches', writeBatches],
  ['merge', merge],
  ['listeners', findListeners],
  ['map', writeMap],
]);

// Only when Node runs this file: a test that imports the phases runs none of them.
if (import.meta.main) {
  const phase = PHASES.get(process.argv[2] ?? '');
  if (phase === undefined) {
    say('Usage: npm run atlas -- artists | fetch | words | years | batches | merge | listeners | map');
    process.exitCode = 1;
  } else {
    await phase();
  }
}
