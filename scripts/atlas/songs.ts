/**
 * The best known songs of the famous artists, from open data and without a key: Wikidata names the songs with an article
 * on some Wikipedia, how many have one and from what year each song is; MusicBrainz gives their recordings and how many
 * releases they are on.
 */
import { ATLAS_PLAN, MUSICBRAINZ_API_URL, WIKIDATA_SONGS, WIKIDATA_SPARQL_URL, WIKIDATA_TIMEOUT_MS } from '@constants';

import type {
  KnownRecording,
  KnownSong,
  MusicBrainzRecordingSearch,
  SeedArtist,
  SongRecording,
  WikidataAnswer,
} from './atlas-build.model';
import { getJson, readCache, say, writeCache } from './net';
import { bestKnown, recordingsOfSongs, songsOfAnswer } from './pick';
import { MB_GAP, WIKIDATA_GAP, chunks, failed } from './sources';

/** The most recordings MusicBrainz gives in one answer. */
const RECORDINGS_MAX = 100;
/** What MusicBrainz answers is saved in the cache once every so many searches. */
const SAVED_EVERY = 20;

/** The query of Wikidata for the songs of these artists that have an article, with their titles and their first year. */
const songsQuery = (mbids: readonly string[]): string =>
  `SELECT ?mbid ?song (GROUP_CONCAT(DISTINCT ?label; separator="\\t") AS ?titles) (MAX(?links) AS ?n) ` +
  `(MIN(YEAR(?date)) AS ?year) WHERE { hint:Query hint:optimizer "None" . ` +
  `VALUES ?mbid { ${mbids.map(mbid => `"${mbid}"`).join(' ')} } ?artist wdt:P434 ?mbid . ` +
  `?song wdt:P175 ?artist ; wikibase:sitelinks ?links . FILTER(?links > 0) ` +
  `?song wdt:P31 ?kind . FILTER(?kind IN (${WIKIDATA_SONGS.kinds.map(id => `wd:${id}`).join(', ')})) ` +
  `OPTIONAL { ?song wdt:P577 ?date } ` +
  `?song rdfs:label ?label . FILTER(LANG(?label) IN ("it", "en", "es", "fr", "de", "mul")) } GROUP BY ?mbid ?song`;

/** The songs of each artist with an article on some Wikipedia, kept in the cache. */
const fetchSongs = async (mbids: readonly string[]): Promise<Record<string, KnownSong[]>> => {
  const songs = readCache<Record<string, KnownSong[]>>('artist-songs.json', {});
  const missing = chunks(
    mbids.filter(mbid => songs[mbid] === undefined),
    WIKIDATA_SONGS.artistsPerQuery,
  );
  for (const [index, batch] of missing.entries()) {
    const url = `${WIKIDATA_SPARQL_URL}?format=json&query=${encodeURIComponent(songsQuery(batch))}`;
    try {
      const found = songsOfAnswer(batch, await getJson<WikidataAnswer>(url, WIKIDATA_GAP, WIKIDATA_TIMEOUT_MS));
      Object.assign(songs, found);
      writeCache('artist-songs.json', songs);
      say(`songs from Wikidata ${index + 1}/${missing.length}: ${Object.values(found).flat().length}`);
    } catch (error) {
      failed('songs from Wikidata', error);
    }
  }
  return songs;
};

/**
 * The search of MusicBrainz for an artist's recordings with the titles of these songs, on official releases and not live:
 * only those with a code, or all.
 */
const recordingsUrl = (mbid: string, songs: readonly KnownSong[], coded: boolean): string => {
  const titles = [...new Set(songs.flatMap(song => song.titles))].map(
    title => `recording:"${title.replace(/["\\]/g, ' ')}"`,
  );
  const query =
    `arid:${mbid} AND status:official AND NOT comment:live AND NOT video:true${coded ? ' AND isrc:*' : ''} ` +
    `AND (${titles.join(' OR ')})`;
  return `${MUSICBRAINZ_API_URL}/recording?query=${encodeURIComponent(query)}&fmt=json&limit=${RECORDINGS_MAX}`;
};

/**
 * What MusicBrainz knows of these songs of an artist, null for a song it does not know. An answer that holds only the
 * first 100 recordings of more may miss a song, so its songs are asked again in two halves, down to one.
 */
const searchRecordings = async (
  mbid: string,
  songs: readonly KnownSong[],
  coded: boolean,
): Promise<(SongRecording | null)[]> => {
  const answer = await getJson<MusicBrainzRecordingSearch>(recordingsUrl(mbid, songs, coded), MB_GAP);
  if (!Array.isArray(answer?.recordings)) {
    throw new Error('the answer has no list of recordings');
  }
  if ((answer.count ?? 0) <= RECORDINGS_MAX || songs.length === 1) {
    return recordingsOfSongs(songs, answer.recordings);
  }
  const half = Math.ceil(songs.length / 2);
  const first = await searchRecordings(mbid, songs.slice(0, half), coded);
  return [...first, ...(await searchRecordings(mbid, songs.slice(half), coded))];
};

/**
 * The same, from the recordings with a code first: they are fewer, and the sound is found by the code. Only the songs
 * with none are searched among all the recordings.
 */
const recordingsOf = async (mbid: string, songs: readonly KnownSong[]): Promise<(SongRecording | null)[]> => {
  const coded = await searchRecordings(mbid, songs, true);
  const others = songs.filter((_, place) => coded[place] === null);
  const found = others.length === 0 ? [] : await searchRecordings(mbid, others, false);
  return coded.map((recording, place) => recording ?? found[others.indexOf(songs[place] as KnownSong)] ?? null);
};

/** The key of a song in the cache: the artist and the song, since a duet is a song of both. */
const songKey = (mbid: string, song: KnownSong): string => `${mbid}#${song.id}`;

/** What MusicBrainz knows of the first songs of each artist, null for a song it does not know, kept in the cache. */
const fetchRecordings = async (
  artists: readonly SeedArtist[],
  songs: Readonly<Record<string, readonly KnownSong[]>>,
): Promise<Record<string, SongRecording | null>> => {
  const known = readCache<Record<string, SongRecording | null>>('song-recordings.json', {});
  const missing = artists.flatMap(({ mbid, italian }) => {
    const { articles, looked } = italian ? ATLAS_PLAN.known.italian : ATLAS_PLAN.known.international;
    const lookedAt = (songs[mbid] ?? []).filter(song => song.articles >= articles).slice(0, looked);
    return chunks(
      lookedAt.filter(song => known[songKey(mbid, song)] === undefined),
      WIKIDATA_SONGS.songsPerSearch,
    ).map(batch => ({ mbid, batch }));
  });
  for (const [index, { mbid, batch }] of missing.entries()) {
    try {
      const found = await recordingsOf(mbid, batch);
      batch.forEach((song, place) => (known[songKey(mbid, song)] = found[place] ?? null));
    } catch (error) {
      failed(`recordings of ${mbid}`, error);
    }
    if ((index + 1) % SAVED_EVERY === 0 || index + 1 === missing.length) {
      writeCache('song-recordings.json', known);
      say(`recordings ${index + 1}/${missing.length}`);
    }
  }
  return known;
};

/**
 * The best known songs of each famous artist: those with an article on the most Wikipedias, then on the most releases.
 *
 * @param artists The famous artists.
 * @returns By artist, its songs with the recording of each, so many at most.
 */
export const fetchKnownSongs = async (artists: readonly SeedArtist[]): Promise<Record<string, KnownRecording[]>> => {
  const songs = await fetchSongs(artists.map(artist => artist.mbid));
  const recordings = await fetchRecordings(artists, songs);
  return Object.fromEntries(
    artists.map(({ mbid }) => [
      mbid,
      bestKnown(songs[mbid] ?? [], song => recordings[songKey(mbid, song)], ATLAS_PLAN.known.kept),
    ]),
  );
};
