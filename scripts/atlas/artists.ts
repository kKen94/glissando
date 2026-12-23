/**
 * The phases of the atlas script that find the artists people listen to and their songs. Wikidata names the Italian
 * artists, ListenBrainz the most listened ones, those people listen to with them, and how much; both give their genres.
 * Then each artist gives its songs with an article on Wikipedia and its most listened ones, which ListenBrainz tells only
 * to who has a user token.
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

import { fetchComposerIds, fetchLatinNames, fetchSongwriterIds, fetchTagged } from './artist-details';
import type {
  ArtistListensRow,
  ArtistMetadata,
  Candidate,
  KeptSongs,
  KnownArtist,
  KnownRecording,
  SeedArtist,
  SitewideArtists,
  TopRecordingRow,
  WikidataAnswer,
} from './atlas-build.model';
import { getJson, listenBrainzToken, readCache, say, writeCache } from './net';
import { byListens, heardUnderTitles, mostListened } from './pick';
import { genresOfTags, heardArtists, rareArtists, seedArtists } from './pick-artists';
import { fetchKnownSongs } from './songs';
import { LB_GAP, SAVED_EVERY, WIKIDATA_GAP, chunks, failed, fetchNeighbours } from './sources';

/** The most artists ListenBrainz tells the listens of in a request. */
const LISTENS_BATCH = 1000;
/** The periods whose most listened artists ListenBrainz names, a thousand each. */
const PERIODS = ['all_time', 'year', 'this_year', 'half_yearly', 'quarter', 'month', 'this_month', 'week'] as const;

/** The query of Wikidata for the artists of Italy with an id of MusicBrainz. */
const italianQuery = (): string => {
  const italy = WIKIDATA_ARTISTS.italy.map(id => `wd:${id}`).join(' ');
  return (
    `SELECT DISTINCT ?mbid WHERE { VALUES ?country { ${italy} } ?artist wdt:P434 ?mbid . ` +
    `{ ?artist wdt:P27 ?country } UNION { ?artist wdt:P495 ?country } UNION { ?artist wdt:P17 ?country } }`
  );
};

/**
 * The MusicBrainz ids of the Italian artists of Wikidata, kept in the cache.
 *
 * @throws {Error} When Wikidata does not answer, or names nobody.
 */
const fetchItalianIds = async (): Promise<string[]> => {
  const known = readCache<string[]>('italian-artists.json', []);
  if (known.length > 0) {
    return known;
  }
  const url = `${WIKIDATA_SPARQL_URL}?format=json&query=${encodeURIComponent(italianQuery())}`;
  const answer = await getJson<WikidataAnswer>(url, WIKIDATA_GAP, WIKIDATA_TIMEOUT_MS);
  const ids = (answer?.results?.bindings ?? []).flatMap(row => row.mbid?.value ?? []);
  if (ids.length === 0) {
    throw new Error('Wikidata named no Italian artist: try again later.');
  }
  writeCache('italian-artists.json', ids);
  return ids;
};

/** The most listened artists of ListenBrainz, in several periods, kept in the cache. */
const fetchFamousIds = async (): Promise<string[]> => {
  const periods = readCache<Record<string, string[]>>('sitewide.json', {});
  for (const period of PERIODS.filter(name => periods[name] === undefined)) {
    try {
      const url = `${LISTENBRAINZ_API_URL}/stats/sitewide/artists?range=${period}&count=1000`;
      const answer = await getJson<SitewideArtists>(url, LB_GAP);
      periods[period] = (answer?.payload?.artists ?? []).flatMap(artist => artist.artist_mbid ?? []);
      writeCache('sitewide.json', periods);
    } catch (error) {
      failed(`most listened artists, ${period}`, error);
    }
  }
  return [...new Set(Object.values(periods).flat())];
};

/** The header with the user token of ListenBrainz: the token goes nowhere else. */
export const authorized = (token: string): Readonly<Record<string, string>> => ({ Authorization: `Token ${token}` });

/**
 * How many times ListenBrainz counted the songs of each artist, a thousand artists a request, kept in the cache. One bad
 * id makes it refuse them all without saying which: then the request is split, until that id is alone and counts 0.
 */
const fetchListens = async (mbids: readonly string[], token: string): Promise<Record<string, number>> => {
  const listens = readCache<Record<string, number>>('artist-listens.json', {});
  const ask = async (batch: readonly string[]): Promise<void> => {
    try {
      const url = `${LISTENBRAINZ_API_URL}/popularity/artist`;
      const rows = await getJson<ArtistListensRow[]>(url, LB_GAP, undefined, authorized(token), {
        artist_mbids: batch,
      });
      batch.forEach(mbid => (listens[mbid] = 0));
      for (const row of rows ?? []) {
        listens[row.artist_mbid ?? ''] = row.total_listen_count ?? 0;
      }
    } catch (error) {
      if (!(error instanceof Error && error.message.startsWith('400 '))) {
        failed('listens of artists', error);
      } else if (batch.length === 1) {
        listens[batch[0] as string] = 0;
      } else {
        const half = Math.ceil(batch.length / 2);
        await ask(batch.slice(0, half));
        await ask(batch.slice(half));
      }
    }
  };
  const missing = chunks(
    [...new Set(mbids)].filter(mbid => listens[mbid] === undefined),
    LISTENS_BATCH,
  );
  for (const [index, batch] of missing.entries()) {
    await ask(batch);
    writeCache('artist-listens.json', listens);
    say(`listens of artists ${index + 1}/${missing.length}`);
  }
  return listens;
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

/** The user token of ListenBrainz. */
export const requiredToken = (): string => {
  const token = listenBrainzToken();
  if (token === null) {
    throw new Error('ListenBrainz tells what people listen to only to who has a user token: see listenBrainzToken.');
  }
  return token;
};

/**
 * How many times ListenBrainz counted the songs of each candidate: the Italian artists, the most famous ones and those
 * near them; then those near every artist chosen so far, as a well-known one may be near none of the most famous.
 */
const fetchCandidateListens = async (
  italian: ReadonlySet<string>,
  famous: readonly string[],
  token: string,
): Promise<Record<string, number>> => {
  const ids = new Set([...italian, ...famous]);
  const listensNear = async (artists: readonly string[]): Promise<Record<string, number>> => {
    const near = await fetchNeighbours(artists);
    artists.flatMap(mbid => near[mbid] ?? []).forEach(mbid => ids.add(mbid));
    const counted = await fetchListens([...ids], token);
    // The cache has the artists of the poor genres too, from a run before: they are not among the most listened.
    return Object.fromEntries(Object.entries(counted).filter(([mbid]) => ids.has(mbid)));
  };
  return listensNear(heardArtists(italian, await listensNear(famous)));
};

/**
 * Phase `artists`: the artists the atlas takes songs from, by how much people listen to them, with their genres; then
 * those of the exact genres that have few.
 *
 * @returns The artists, the Italian ones first, and last those who come for their genre.
 * @throws {Error} When there is no user token, or Wikidata does not answer: the phase writes nothing then.
 */
export const fetchArtists = async (): Promise<SeedArtist[]> => {
  const token = requiredToken();
  const people = {
    italian: new Set(await fetchItalianIds()),
    songwriters: new Set(await fetchSongwriterIds()),
    composers: new Set(await fetchComposerIds()),
  };
  const listens = await fetchCandidateListens(people.italian, await fetchFamousIds(), token);
  const heard = heardArtists(people.italian, listens);
  const known = await withWikidataGenres(heard, await fetchKnownArtists(heard));
  const untagged = heard.filter(mbid => genresOfTags(known[mbid]?.tags ?? []).families.length === 0);
  const artists = seedArtists(heard, { ...people, known, listens, neighbours: await fetchNeighbours(untagged) });
  const tagged = await fetchTagged(artists);
  const found = Object.assign({}, ...Object.values(tagged)) as Record<string, KnownArtist>;
  const rare = rareArtists(
    artists,
    Object.fromEntries(Object.entries(tagged).map(([style, own]) => [style, Object.keys(own)])),
    { ...people, known: found, listens: await fetchListens(Object.keys(found), token), neighbours: {} },
  );
  const names = await fetchLatinNames([...artists, ...rare]);
  return [...artists, ...rare].map(artist => ({
    ...artist,
    name: names[artist.mbid] ?? artist.name,
    rare: artist.rare || artist.styles.some(style => style in tagged),
  }));
};

/**
 * Each artist's most listened recordings, from ListenBrainz's popularity, the first ones the plan looks at, kept in the
 * cache.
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
      const url = `${LISTENBRAINZ_API_URL}/popularity/top-recordings-for-artist/${artist.mbid}`;
      const answer = await getJson<TopRecordingRow[]>(url, LB_GAP, undefined, authorized(token));
      answers[artist.mbid] = [...(answer ?? [])]
        .sort(byListens)
        .slice(0, ATLAS_PLAN.listened.looked)
        .map(row => ({
          recording_mbid: row.recording_mbid,
          recording_name: row.recording_name,
          artist_mbids: row.artist_mbids,
          length: row.length,
          total_listen_count: row.total_listen_count,
          total_user_count: row.total_user_count,
        }));
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('401 ')) {
        writeCache('artist-tops.json', answers);
        throw new Error('ListenBrainz refused the token: check it.', { cause: error });
      }
      failed(`artist tops of ${artist.name}`, error);
    }
    if ((index + 1) % SAVED_EVERY === 0 || index === missing.length - 1) {
      writeCache('artist-tops.json', answers);
      say(`artist tops ${index + 1}/${missing.length}`);
    }
  }
  return answers;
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
 * The songs a new atlas is made of: those of the atlas before it; then those of each artist, with its families and
 * genres, the ones with an article on Wikipedia before its most listened ones on ListenBrainz, each once.
 *
 * @param artists The artists, from the phase `artists`.
 * @param kept The songs of the atlas before, which tells how well known each is, but not how many people listen to it.
 * @returns The candidates, those of the atlas before first, with the people ListenBrainz counts now.
 * @throws {Error} When there is no user token, or ListenBrainz refuses it.
 */
export const fetchCandidates = async (
  artists: readonly SeedArtist[],
  kept: Pick<KeptSongs, 'candidates' | 'metadata'>,
): Promise<Candidate[]> => {
  const token = requiredToken();
  const known = await fetchKnownSongs(artists);
  keepDetails(Object.values(known).flat());
  const tops = await fetchArtistTops(artists, token);
  const before = kept.candidates.map(candidate => {
    const { title, artistMbid } = kept.metadata[candidate.mbid] as OpenRecording;
    return { ...candidate, ...heardUnderTitles([title], tops[artistMbid] ?? []) };
  });
  const found = artists.flatMap((artist): Candidate[] => {
    const own = known[artist.mbid] ?? [];
    const rows = tops[artist.mbid] ?? [];
    const { families, styles, italian } = artist;
    return [
      ...own.map(({ mbid, titles }) => ({ mbid, ...heardUnderTitles(titles, rows), famous: true })),
      ...mostListened(artist, rows, own).map(song => ({ ...song, famous: false })),
    ].map(song => ({ ...song, families, styles, italian }));
  });
  return [...before, ...found];
};
