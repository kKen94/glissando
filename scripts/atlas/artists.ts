/**
 * The phases of the atlas script that find the famous artists and their best known songs: Wikidata names the artists,
 * ListenBrainz gives their genres and, to who has a user token, the most listened recordings of those with few songs
 * known to Wikipedia.
 */
import {
  ATLAS_PLAN,
  LISTENBRAINZ_API_URL,
  METADATA_BATCH,
  WIKIDATA_ARTISTS,
  WIKIDATA_SPARQL_URL,
  WIKIDATA_TIMEOUT_MS,
} from '@constants';
import type { OpenRecording } from '@models';

import type {
  ArtistMetadata,
  Candidate,
  KnownArtist,
  KnownRecording,
  SeedArtist,
  TopRecordingRow,
  WikidataAnswer,
} from './atlas-build.model';
import { getJson, listenBrainzToken, readCache, say, writeCache } from './net';
import { genresOfTags, hitsOf, mostListened, seedArtists } from './pick';
import { fetchKnownSongs } from './songs';
import { LB_GAP, WIKIDATA_GAP, chunks, failed, fetchMetadata } from './sources';

/** The most listened recordings of the artists are saved in the cache once every so many artists. */
const TOPS_SAVED_EVERY = 20;

/** The query of Wikidata for the famous artists with a mark, a record label or a genre, the most linked first. */
const artistsQuery = (italian: boolean, mark: string, limit: number): string => {
  const items = (ids: readonly string[]): string => ids.map(id => `wd:${id}`).join(' ');
  const italy = italian
    ? `{ ?artist wdt:P27 ?country } UNION { ?artist wdt:P495 ?country } VALUES ?country { ${items(WIKIDATA_ARTISTS.italy)} } `
    : '';
  return (
    `SELECT ?mbid (MAX(?links) AS ?n) WHERE { ?artist wdt:P434 ?mbid ; wikibase:sitelinks ?links ; wdt:${mark} ?mark . ` +
    `{ ?artist wdt:P106 ?job VALUES ?job { ${items(WIKIDATA_ARTISTS.occupations)} } } UNION ` +
    `{ ?artist wdt:P31 ?kind VALUES ?kind { ${items(WIKIDATA_ARTISTS.groups)} } } ${italy}} ` +
    `GROUP BY ?mbid ORDER BY DESC(?n) LIMIT ${limit}`
  );
};

/**
 * The famous artists one query of Wikidata finds, with the number of Wikipedia articles of each. A query takes half a
 * minute or more, so its answer is kept in the cache: a phase stopped by another query asks only that one again.
 */
const wikidataArtists = async (italian: boolean, mark: string, limit: number): Promise<[string, number][]> => {
  const answers = readCache<Record<string, [string, number][]>>('wikidata.json', {});
  const key = `${italian ? 'italian' : 'all'}#${mark}#${limit}`;
  const known = answers[key];
  if (known !== undefined) {
    return known;
  }
  const url = `${WIKIDATA_SPARQL_URL}?format=json&query=${encodeURIComponent(artistsQuery(italian, mark, limit))}`;
  const answer = await getJson<WikidataAnswer>(url, WIKIDATA_GAP, WIKIDATA_TIMEOUT_MS);
  const found = (answer?.results?.bindings ?? []).flatMap((row): [string, number][] =>
    row.mbid?.value === undefined ? [] : [[row.mbid.value, Number(row.n?.value ?? 0)]],
  );
  if (found.length > 0) {
    answers[key] = found;
    writeCache('wikidata.json', answers);
  }
  return found;
};

/** The MusicBrainz ids of the famous artists with any mark, the most linked first: so many at most. */
const wikidataIds = async (italian: boolean, limit: number): Promise<string[]> => {
  const links = new Map<string, number>();
  for (const mark of WIKIDATA_ARTISTS.marks) {
    for (const [mbid, count] of await wikidataArtists(italian, mark, limit)) {
      links.set(mbid, Math.max(links.get(mbid) ?? 0, count));
    }
  }
  return [...links]
    .sort((a, b) => b[1] - a[1])
    .map(([mbid]) => mbid)
    .slice(0, limit);
};

/** What ListenBrainz says of each artist, 25 a request: name, country and tags; null for one it does not know. */
const fetchKnownArtists = async (mbids: readonly string[]): Promise<Record<string, KnownArtist | null>> => {
  const known = readCache<Record<string, KnownArtist | null>>('artist-tags.json', {});
  const missing = chunks(
    [...new Set(mbids)].filter(mbid => !(mbid in known)),
    METADATA_BATCH,
  );
  for (const [index, batch] of missing.entries()) {
    const url = `${LISTENBRAINZ_API_URL}/metadata/artist/?artist_mbids=${batch.join(',')}&inc=tag`;
    try {
      const answer = await getJson<ArtistMetadata[]>(url, LB_GAP);
      const rows = new Map((Array.isArray(answer) ? answer : []).map(row => [row.artist_mbid, row]));
      for (const mbid of batch) {
        const row = rows.get(mbid);
        known[mbid] =
          row === undefined
            ? null
            : {
                name: row.name ?? '',
                area: row.area ?? null,
                tags: (row.tag?.artist ?? []).flatMap(tag =>
                  tag.tag === undefined ? [] : [{ tag: tag.tag, count: tag.count ?? 0 }],
                ),
              };
      }
      writeCache('artist-tags.json', known);
      say(`artists ${index + 1}/${missing.length}`);
    } catch (error) {
      failed('artists', error);
    }
  }
  return known;
};

/** The query of Wikidata for the English names of the genres of these artists. */
const genresQuery = (mbids: readonly string[]): string =>
  `SELECT ?mbid ?label WHERE { VALUES ?mbid { ${mbids.map(mbid => `"${mbid}"`).join(' ')} } ` +
  `?artist wdt:P434 ?mbid ; wdt:${WIKIDATA_ARTISTS.genre} ?genre . ?genre rdfs:label ?label . ` +
  `FILTER(LANG(?label) = "en") }`;

/** The genres Wikidata gives these artists, by their English names, kept in the cache. */
const fetchWikidataGenres = async (mbids: readonly string[]): Promise<Record<string, string[]>> => {
  const genres = readCache<Record<string, string[]>>('wikidata-genres.json', {});
  const missing = chunks(
    mbids.filter(mbid => genres[mbid] === undefined),
    WIKIDATA_ARTISTS.genresBatch,
  );
  for (const [index, batch] of missing.entries()) {
    const url = `${WIKIDATA_SPARQL_URL}?format=json&query=${encodeURIComponent(genresQuery(batch))}`;
    try {
      const answer = await getJson<WikidataAnswer>(url, WIKIDATA_GAP, WIKIDATA_TIMEOUT_MS);
      const found: Record<string, string[]> = Object.fromEntries(batch.map(mbid => [mbid, []]));
      for (const row of answer?.results?.bindings ?? []) {
        const mbid = row.mbid?.value;
        const label = row.label?.value;
        if (mbid !== undefined && label !== undefined) {
          found[mbid]?.push(label.toLowerCase());
        }
      }
      Object.assign(genres, found);
      writeCache('wikidata-genres.json', genres);
      say(`genres from Wikidata ${index + 1}/${missing.length}`);
    } catch (error) {
      failed('genres from Wikidata', error);
    }
  }
  return genres;
};

/**
 * The artists ListenBrainz knows, where those with no genre among their tags on MusicBrainz take the genres Wikidata
 * gives them, as tags given once each.
 */
const withWikidataGenres = async (
  mbids: readonly string[],
  known: Readonly<Record<string, KnownArtist | null>>,
): Promise<Record<string, KnownArtist | null>> => {
  const untagged = [...new Set(mbids)].filter(mbid => {
    const artist = known[mbid];
    return artist !== undefined && artist !== null && genresOfTags(artist.tags).families.length === 0;
  });
  const genres = await fetchWikidataGenres(untagged);
  return Object.fromEntries(
    Object.entries(known).map(([mbid, artist]) => {
      const names = untagged.includes(mbid) ? (genres[mbid] ?? []) : [];
      return [
        mbid,
        artist !== null && names.length > 0 ? { ...artist, tags: names.map(tag => ({ tag, count: 1 })) } : artist,
      ];
    }),
  );
};

/**
 * Phase `artists`: the famous artists the atlas starts from, from Wikidata, with their genres from ListenBrainz, or
 * from Wikidata when MusicBrainz has none.
 *
 * @returns The artists, the Italian ones first.
 * @throws {Error} When Wikidata does not answer: the phase writes nothing then.
 */
export const fetchArtists = async (): Promise<SeedArtist[]> => {
  const { italian, international, asked } = ATLAS_PLAN.artists;
  const italianIds = await wikidataIds(true, italian * asked);
  const allIds = await wikidataIds(false, (italian + international) * asked);
  const ids = [...italianIds, ...allIds];
  return seedArtists(italianIds, allIds, await withWikidataGenres(ids, await fetchKnownArtists(ids)));
};

/**
 * Each famous artist's most listened recordings, from ListenBrainz's popularity, the first ones the plan looks at,
 * kept in the cache. The token goes only in the header of the request.
 *
 * @throws When ListenBrainz refuses the token, after saving what came before.
 */
const fetchArtistTops = async (
  artists: readonly SeedArtist[],
  token: string,
): Promise<Record<string, TopRecordingRow[]>> => {
  const answers = readCache<Record<string, TopRecordingRow[]>>('artist-tops.json', {});
  const missing = artists.filter(artist => answers[artist.mbid] === undefined);
  for (const [index, artist] of missing.entries()) {
    try {
      const answer = await getJson<TopRecordingRow[]>(
        `${LISTENBRAINZ_API_URL}/popularity/top-recordings-for-artist/${artist.mbid}`,
        LB_GAP,
        undefined,
        { Authorization: `Token ${token}` },
      );
      answers[artist.mbid] = (answer ?? []).slice(0, ATLAS_PLAN.listened.looked).map(row => ({
        recording_mbid: row.recording_mbid,
        total_listen_count: row.total_listen_count,
      }));
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('401 ')) {
        writeCache('artist-tops.json', answers);
        throw new Error('ListenBrainz refused the token: check it, or take it away to use the radios.', {
          cause: error,
        });
      }
      failed(`artist tops of ${artist.name}`, error);
    }
    if ((index + 1) % TOPS_SAVED_EVERY === 0 || index === missing.length - 1) {
      writeCache('artist-tops.json', answers);
      say(`artist tops ${index + 1}/${missing.length}`);
    }
  }
  return answers;
};

/** By artist, its most listened recordings, the first ones the plan looks at; none without a ListenBrainz token. */
const fetchListened = async (artists: readonly SeedArtist[]): Promise<Record<string, string[]>> => {
  const token = artists.length === 0 ? null : listenBrainzToken();
  say(
    `${artists.length} artists with few known songs` +
      (token === null ? '' : ': more come from their most listened recordings'),
  );
  const rows = token === null ? {} : await fetchArtistTops(artists, token);
  return Object.fromEntries(
    artists.map(({ mbid }) => [mbid, mostListened(rows[mbid] ?? []).slice(0, ATLAS_PLAN.listened.looked)]),
  );
};

/**
 * Saves the details of the known songs and their years where the next phases look for them, so nobody asks ListenBrainz
 * for the details, or MusicBrainz again for the year of the first release.
 */
const keepDetails = (known: readonly KnownRecording[]): void => {
  const metadata = readCache<Record<string, OpenRecording | null>>('metadata.json', {});
  const years = readCache<Record<string, number | null>>('years.json', {});
  for (const { mbid, title, artist, artistMbid, lengthMs, isrcs, year } of known) {
    metadata[mbid] = { mbid, title, artist, artistMbid, area: '', year, lengthMs, isrcs };
    if (year !== null) {
      years[mbid] = year;
    }
  }
  writeCache('metadata.json', metadata);
  writeCache('years.json', years);
};

/**
 * Phase 1 too: the best known songs of each famous artist, with the artist's families and genres: first those with an
 * article on Wikipedia, then, with a ListenBrainz token, its most listened recordings, up to so many an artist.
 *
 * @param artists The famous artists, from the phase `artists`.
 * @returns The candidates, the best known songs of each artist first.
 */
export const fetchArtistCandidates = async (artists: readonly SeedArtist[]): Promise<Candidate[]> => {
  const known = await fetchKnownSongs(artists);
  const listened = await fetchListened(
    artists.filter(({ mbid }) => (known[mbid] ?? []).length < ATLAS_PLAN.listened.upTo),
  );
  const metadata = await fetchMetadata(Object.values(listened).flat());
  keepDetails(Object.values(known).flat());
  return artists.flatMap(({ mbid: artistMbid, families, styles, italian }): Candidate[] => {
    const own = known[artistMbid] ?? [];
    const more = hitsOf(listened[artistMbid] ?? [], metadata, ATLAS_PLAN.listened.upTo - own.length, own);
    return [...own.map(({ mbid }) => mbid), ...more].map(mbid => ({
      mbid,
      popularity: 100,
      families,
      styles,
      italianRadio: italian,
    }));
  });
};
