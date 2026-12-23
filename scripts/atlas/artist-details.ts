/**
 * What the atlas script asks about its artists, besides how much people listen to them: who writes their songs in Italy
 * and who makes music for TV series, which Wikidata tells; who people tagged on MusicBrainz with each exact genre that has
 * few artists; and how to write in Latin letters a name in another script.
 */
import {
  ATLAS_PLAN,
  GENRE_FAMILIES,
  MUSICBRAINZ_API_URL,
  STYLE_KEY_PREFIX,
  WIKIDATA_ARTISTS,
  WIKIDATA_SPARQL_URL,
  WIKIDATA_TIMEOUT_MS,
} from '@constants';

import type {
  KnownArtist,
  MusicBrainzArtistSearch,
  SeedArtist,
  TaggedArtists,
  WikidataAnswer,
} from './atlas-build.model';
import { getJson, readCache, say, writeCache } from './net';
import { isLatin, namesOfStyle } from './pick-artists';
import { MB_GAP, WIKIDATA_GAP, chunks, failed } from './sources';

/** The artists of a page of MusicBrainz's search, and the most a search gives in all its pages. */
const PAGE = 100;
const SEARCH_MOST = 500;
/** The years a genre with more artists than a search gives is asked by: the well known artists have one. */
const BORN = ['1000 TO 1929', '1930 TO 1949', '1950 TO 1964', '1965 TO 1979', '1980 TO 1994', '1995 TO 2100'] as const;

/** The MusicBrainz ids Wikidata answers to a query, kept in a file of the cache. */
const fetchIds = async (name: string, query: string): Promise<string[]> => {
  const known = readCache<string[]>(name, []);
  if (known.length > 0) {
    return known;
  }
  const url = `${WIKIDATA_SPARQL_URL}?format=json&query=${encodeURIComponent(query)}`;
  const answer = await getJson<WikidataAnswer>(url, WIKIDATA_GAP, WIKIDATA_TIMEOUT_MS);
  const ids = (answer?.results?.bindings ?? []).flatMap(row => row.mbid?.value ?? []);
  writeCache(name, ids);
  return ids;
};

/**
 * The MusicBrainz ids of the Italian artists who write their songs, by their occupation on Wikidata.
 *
 * @throws {Error} When Wikidata does not answer.
 */
export const fetchSongwriterIds = async (): Promise<string[]> => {
  const italy = WIKIDATA_ARTISTS.italy.map(id => `wd:${id}`).join(' ');
  return fetchIds(
    'italian-songwriters.json',
    `SELECT DISTINCT ?mbid WHERE { VALUES ?country { ${italy} } ` +
      `?artist wdt:P106 wd:${WIKIDATA_ARTISTS.songwriter} ; wdt:P434 ?mbid ; wdt:P27|wdt:P495 ?country }`,
  );
};

/**
 * The MusicBrainz ids of who makes music mostly for TV series, by the works each composed on Wikidata.
 *
 * @throws {Error} When Wikidata does not answer.
 */
export const fetchComposerIds = async (): Promise<string[]> => {
  const { series, share } = ATLAS_PLAN.composers;
  return fetchIds(
    'tv-composers.json',
    // The composers of enough series are found first, as counting every film of every composer takes too long.
    `SELECT ?mbid WHERE { { SELECT ?artist (COUNT(DISTINCT ?work) AS ?series) WHERE ` +
      `{ ?work wdt:P86 ?artist ; wdt:P31/wdt:P279* wd:${WIKIDATA_ARTISTS.series} } ` +
      `GROUP BY ?artist HAVING(COUNT(DISTINCT ?work) >= ${series}) } ?artist wdt:P434 ?mbid . ` +
      `OPTIONAL { ?film wdt:P86 ?artist ; wdt:P31 wd:${WIKIDATA_ARTISTS.film} } } ` +
      `GROUP BY ?mbid ?series HAVING(?series >= ${share} * COUNT(DISTINCT ?film))`,
  );
};

/** The artists a search of MusicBrainz finds, page by page, as many as it gives. */
const searchArtists = async (query: string): Promise<{ total: number; found: Record<string, KnownArtist> }> => {
  const found: Record<string, KnownArtist> = {};
  for (let offset = 0; ; offset += PAGE) {
    const url = `${MUSICBRAINZ_API_URL}/artist?query=${encodeURIComponent(query)}&fmt=json&limit=${PAGE}&offset=${offset}`;
    const answer = await getJson<MusicBrainzArtistSearch>(url, MB_GAP);
    const rows = answer?.artists;
    if (rows === undefined) {
      throw new Error('the answer has no list of artists');
    }
    for (const artist of rows) {
      found[artist.id] = {
        name: artist.name,
        area: artist.area?.name ?? null,
        tags: (artist.tags ?? []).map(({ name, count }) => ({ tag: name, count })),
      };
    }
    if (rows.length < PAGE || offset + PAGE >= SEARCH_MOST) {
      return { total: answer?.count ?? 0, found };
    }
  }
};

/**
 * The artists people tagged on MusicBrainz with each exact genre that has fewer than `ATLAS_PLAN.artists.genre` says,
 * under any name of the genre, kept in the cache.
 *
 * @param artists The artists already chosen, with their genres.
 * @returns For each of those genres, its artists with their tags.
 */
export const fetchTagged = async (artists: readonly SeedArtist[]): Promise<TaggedArtists> => {
  const tagged = readCache<Record<string, Record<string, KnownArtist>>>('tagged-artists.json', {});
  const poor = GENRE_FAMILIES.flatMap(family => [...family.styles]).filter(
    style =>
      namesOfStyle(style).length > 0 &&
      artists.filter(({ styles }) => styles.includes(style.slice(STYLE_KEY_PREFIX.length))).length <
        ATLAS_PLAN.artists.genre.artists,
  );
  for (const style of poor) {
    const name = style.slice(STYLE_KEY_PREFIX.length);
    if (tagged[name] !== undefined) {
      continue;
    }
    const query = `tag:(${namesOfStyle(style)
      .map(tag => `"${tag}"`)
      .join(' OR ')})`;
    try {
      const { total, found } = await searchArtists(query);
      for (const years of total > SEARCH_MOST ? BORN : []) {
        Object.assign(found, (await searchArtists(`${query} AND begin:[${years}]`)).found);
      }
      tagged[name] = found;
      writeCache('tagged-artists.json', tagged);
      say(`${Object.keys(found).length} artists of ${name}`);
    } catch (error) {
      failed(`artists of ${name}`, error);
    }
  }
  return tagged;
};

/**
 * The names in Latin letters of the artists whose name is in another script, kept in the cache: MusicBrainz sorts every
 * artist by one, as "Tchaikovsky, Pyotr Ilyich".
 *
 * @param artists The artists.
 * @returns The name of each of those, by its MusicBrainz id.
 */
export const fetchLatinNames = async (
  artists: readonly Pick<SeedArtist, 'mbid' | 'name'>[],
): Promise<Record<string, string>> => {
  const names = readCache<Record<string, string>>('latin-names.json', {});
  const missing = artists.filter(({ mbid, name }) => !isLatin(name) && names[mbid] === undefined);
  for (const batch of chunks(missing, PAGE)) {
    const query = encodeURIComponent(`arid:(${batch.map(({ mbid }) => mbid).join(' OR ')})`);
    try {
      const url = `${MUSICBRAINZ_API_URL}/artist?query=${query}&fmt=json&limit=${PAGE}`;
      const answer = await getJson<MusicBrainzArtistSearch>(url, MB_GAP);
      for (const artist of answer?.artists ?? []) {
        names[artist.id] = (artist['sort-name'] ?? artist.name).split(', ').reverse().join(' ');
      }
      writeCache('latin-names.json', names);
    } catch (error) {
      failed('names of artists', error);
    }
  }
  return names;
};
