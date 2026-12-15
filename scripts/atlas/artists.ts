/**
 * The phases of the atlas script that find the famous artists and their best known songs: Wikidata names the artists,
 * ListenBrainz gives their genres and, through each artist's radio, their most listened recordings.
 */
import {
  ATLAS_PLAN,
  LISTENBRAINZ_API_URL,
  METADATA_BATCH,
  WIKIDATA_ARTISTS,
  WIKIDATA_SPARQL_URL,
  WIKIDATA_TIMEOUT_MS,
} from '@constants';
import type { ArtistRadioRow } from '@models';

import type {
  ArtistMetadata,
  Candidate,
  KnownArtist,
  PopularityWindow,
  SeedArtist,
  WikidataAnswer,
} from './atlas-build.model';
import { getJson, readCache, say, writeCache } from './net';
import { hitsOf, mostListened, seedArtists } from './pick';
import { LB_GAP, chunks, failed, fetchMetadata } from './sources';

/** Wikidata asks for one query at a time; a pause between the two is polite. */
const WIKIDATA_GAP = 2000;
/** The most recordings a radio by artist gives, in each popularity window. */
const ARTIST_RADIO_MAX = 50;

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

/**
 * Phase `artists`: the famous artists the atlas starts from, from Wikidata, with their genres from ListenBrainz.
 *
 * @returns The artists, the Italian ones first.
 * @throws {Error} When Wikidata does not answer: the phase writes nothing then.
 */
export const fetchArtists = async (): Promise<SeedArtist[]> => {
  const { italian, international, asked } = ATLAS_PLAN.artists;
  const italianIds = await wikidataIds(true, italian * asked);
  const allIds = await wikidataIds(false, (italian + international) * asked);
  return seedArtists(italianIds, allIds, await fetchKnownArtists([...italianIds, ...allIds]));
};

/** The key of an artist radio's answer in the cache: the artist and the popularity window. */
const artistRadioKey = (mbid: string, window: PopularityWindow): string => `${mbid}#${window.from}-${window.to}`;

/** Each famous artist's radio in each popularity window, 50 recordings at most, kept in the cache. */
const fetchArtistRadios = async (artists: readonly SeedArtist[]): Promise<Record<string, ArtistRadioRow[]>> => {
  const answers = readCache<Record<string, ArtistRadioRow[]>>('artist-radios.json', {});
  const missing = artists
    .flatMap(artist => ATLAS_PLAN.artistWindows.map(window => ({ artist, window })))
    .filter(({ artist, window }) => answers[artistRadioKey(artist.mbid, window)] === undefined);
  for (const [index, { artist, window }] of missing.entries()) {
    const key = artistRadioKey(artist.mbid, window);
    const url =
      `${LISTENBRAINZ_API_URL}/lb-radio/artist/${artist.mbid}?mode=easy&max_similar_artists=0` +
      `&max_recordings_per_artist=${ARTIST_RADIO_MAX}&pop_begin=${window.from}&pop_end=${window.to}`;
    try {
      const answer = await getJson<Record<string, ArtistRadioRow[]>>(url, LB_GAP);
      answers[key] = Object.values(answer ?? {}).flat();
      writeCache('artist-radios.json', answers);
      say(
        `artist radio ${index + 1}/${missing.length} ${artist.name} ${window.from}-${window.to}: ${answers[key].length}`,
      );
    } catch (error) {
      failed(`artist radio ${key}`, error);
    }
  }
  return answers;
};

/**
 * Phase 1 too: the best known songs of each famous artist, with the artist's families and genres.
 *
 * @param artists The famous artists, from the phase `artists`.
 * @returns The candidates, the most listened songs of each artist.
 */
export const fetchArtistCandidates = async (artists: readonly SeedArtist[]): Promise<Candidate[]> => {
  const answers = await fetchArtistRadios(artists);
  const looked = artists.map(artist =>
    mostListened(ATLAS_PLAN.artistWindows.flatMap(window => answers[artistRadioKey(artist.mbid, window)] ?? [])).slice(
      0,
      ATLAS_PLAN.lookedPerArtist,
    ),
  );
  const metadata = await fetchMetadata(looked.flat());
  return artists.flatMap((artist, index) =>
    hitsOf(looked[index] ?? [], metadata, ATLAS_PLAN.perArtist).map(mbid => ({
      mbid,
      popularity: 100,
      families: artist.families,
      styles: artist.styles,
      italianRadio: artist.italian,
    })),
  );
};
