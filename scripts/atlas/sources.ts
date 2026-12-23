/**
 * The phases of the atlas script that ask the open services. Each keeps what it learns in the cache after every
 * answer, so it can stop and start again; a request that fails is left out and asked again on the next run.
 */
import { join } from 'node:path';

import {
  ATLAS_PLAN,
  LISTENBRAINZ_API_URL,
  LISTENBRAINZ_LABS_URL,
  LRCLIB_API_URL,
  METADATA_BATCH,
  MUSICBRAINZ_API_URL,
  RECCOBEATS_API_URL,
  SIMILAR_ARTISTS_ALGORITHM,
  SOUND_BATCH,
} from '@constants';
import { comparableTitle, plainText, sameArtist, soundOf } from '@helpers';
import type {
  FeaturesRow,
  LyricsRecord,
  OpenRecording,
  ReccoPage,
  ReccoTrack,
  RecordingMetadata,
  SimilarArtistRow,
  SoundFeatures,
} from '@models';

import type { Chosen, LyricsState, MusicBrainzRecordingSearch } from './atlas-build.model';
import { CACHE, getJson, readCache, say, writeCache, writeText } from './net';
import { atlasRecordingOf, worthSearching, yearsOf } from './pick';

export const LB_GAP = 1100;
const RECCO_GAP = 1000;
const LRCLIB_GAP = 750;
/** MusicBrainz asks for one request a second at most. */
export const MB_GAP = 1100;
/** A pause between a query of Wikidata and the next is polite. */
export const WIKIDATA_GAP = 2000;
/** How many of an artist's closest artists the cache keeps, before the merge keeps those in the atlas. */
const SIMILAR_KEPT = 100;
/** What a service answers one song or one group at a time is saved in the cache once every so many requests. */
export const SAVED_EVERY = 50;
const ARTISTS_PER_CALL = 10;
/** Recordings asked in one search of MusicBrainz: the most a page of its answer holds. */
const RECORDINGS_PER_SEARCH = 100;

/** Says on the terminal that a request failed, and goes on. */
export const failed = (what: string, error: unknown): void =>
  say(`${what}: ${error instanceof Error ? error.message : String(error)}`);

/** The items in groups of `size`, the last one maybe shorter. */
export const chunks = <T>(items: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, (index + 1) * size));

/** Phase 2: the details of every candidate, 25 recordings a request, with the year of the release ListenBrainz names. */
export const fetchMetadata = async (mbids: readonly string[]): Promise<Record<string, OpenRecording>> => {
  const known = readCache<Record<string, OpenRecording | null>>('metadata.json', {});
  const missing = chunks(
    [...new Set(mbids)].filter(mbid => !(mbid in known)),
    METADATA_BATCH,
  );
  for (const [index, batch] of missing.entries()) {
    const url = `${LISTENBRAINZ_API_URL}/metadata/recording/?recording_mbids=${batch.join(',')}&inc=artist%20release`;
    try {
      const answer = (await getJson<Record<string, RecordingMetadata>>(url, LB_GAP)) ?? {};
      batch.forEach(mbid => (known[mbid] = answer[mbid] === undefined ? null : atlasRecordingOf(mbid, answer[mbid])));
    } catch (error) {
      failed('metadata', error);
    }
    if ((index + 1) % SAVED_EVERY === 0 || index + 1 === missing.length) {
      writeCache('metadata.json', known);
      say(`metadata ${index + 1}/${missing.length}`);
    }
  }
  return Object.fromEntries(
    Object.entries(known).filter((entry): entry is [string, OpenRecording] => entry[1] !== null),
  );
};

/** The ids of ReccoBeats for a song it does not find by its code: a search by title, kept when the artist matches. */
const searchIds = async (song: Chosen): Promise<string[]> => {
  const url = `${RECCOBEATS_API_URL}/track/search?searchText=${encodeURIComponent(plainText(song.title))}&size=50`;
  const page = await getJson<ReccoPage<ReccoTrack>>(url, RECCO_GAP);
  return (page?.content ?? [])
    .filter(track => comparableTitle(track.trackTitle ?? '') === comparableTitle(song.title))
    .filter(track => (track.artists ?? []).some(artist => sameArtist(song.artist, artist.name ?? '')))
    .flatMap(track => (track.id === undefined ? [] : [track.id]))
    .slice(0, 10);
};

/** The features of many ids or codes, 40 a request. */
const featuresOf = async (ids: readonly string[]): Promise<FeaturesRow[]> => {
  const rows: FeaturesRow[] = [];
  for (const batch of chunks(ids, SOUND_BATCH)) {
    const page = await getJson<ReccoPage<FeaturesRow>>(
      `${RECCOBEATS_API_URL}/audio-features?ids=${batch.join(',')}`,
      RECCO_GAP,
    );
    rows.push(...(page?.content ?? []));
  }
  return rows;
};

/**
 * The id of an artist on ReccoBeats, from the codes of songs it has: by name, the first of a dozen "Queen" is somebody
 * else.
 */
const artistIdOf = async (name: string, codes: readonly string[]): Promise<string | undefined> => {
  const url = `${RECCOBEATS_API_URL}/track?ids=${codes.join(',')}`;
  const page = await getJson<ReccoPage<ReccoTrack>>(url, RECCO_GAP);
  const ids = (page?.content ?? [])
    .flatMap(track => track.artists ?? [])
    .flatMap(artist => (artist.id !== undefined && sameArtist(name, artist.name ?? '') ? [artist.id] : []));
  const times = (id: string): number => ids.filter(other => other === id).length;
  return [...new Set(ids)].sort((a, b) => times(b) - times(a))[0];
};

/** The ids of ReccoBeats for songs of an artist, from the list of its tracks: see `ATLAS_PLAN.listed`. */
const listedIds = async (artistId: string, songs: readonly Chosen[]): Promise<Map<string, string[]>> => {
  const wanted = new Map(songs.map(song => [comparableTitle(song.title), song.mbid]));
  const ids = new Map<string, string[]>();
  for (let page = 0, left = 1; left > 0 && ids.size < wanted.size; page += 1) {
    const url = `${RECCOBEATS_API_URL}/artist/${artistId}/track?page=${page}&size=50`;
    const answer = await getJson<ReccoPage<ReccoTrack>>(url, RECCO_GAP);
    for (const { id, trackTitle } of answer?.content ?? []) {
      const mbid = wanted.get(comparableTitle(trackTitle ?? ''));
      if (mbid !== undefined && id !== undefined) {
        ids.set(mbid, [...(ids.get(mbid) ?? []), id]);
      }
    }
    left = (answer?.totalPages ?? 0) - page - 1;
    if (left > Math.max(ATLAS_PLAN.listed.pages, ATLAS_PLAN.listed.each * (wanted.size - ids.size))) {
      break;
    }
  }
  return ids;
};

/**
 * Adds the sound of the songs with none from the lists of their artists, those ReccoBeats knows by the code of another
 * song. A list is read once.
 */
const addListedSound = async (
  songs: readonly Chosen[],
  missing: readonly Chosen[],
  sound: Record<string, SoundFeatures | null>,
): Promise<void> => {
  const read = readCache<Record<string, true>>('listed.json', {});
  const artists = [...new Set(missing.map(song => song.artistMbid))].filter(artist => read[artist] === undefined);
  for (const [index, artist] of artists.entries()) {
    const coded = songs.filter(song => song.artistMbid === artist && song.isrcs.length > 0 && sound[song.mbid]);
    const [first] = coded;
    if (first !== undefined) {
      try {
        const codes = coded.slice(0, 6).map(song => song.isrcs[0] as string);
        const id = await artistIdOf(first.artist, codes);
        const own = missing.filter(song => song.artistMbid === artist);
        const ids = id === undefined ? new Map<string, string[]>() : await listedIds(id, own);
        const rows = await featuresOf([...ids.values()].flatMap(tracks => tracks.slice(0, 10)));
        ids.forEach((tracks, mbid) => {
          const found = soundOf(rows.filter(row => tracks.includes(row.id ?? '')));
          if (found !== null) {
            sound[mbid] = found;
          }
        });
        read[artist] = true;
      } catch (error) {
        failed(`the tracks of ${first.artist}`, error);
      }
    }
    if ((index + 1) % SAVED_EVERY === 0 || index + 1 === artists.length) {
      writeCache('sound.json', sound);
      writeCache('listed.json', read);
      say(`sound by artist ${index + 1}/${artists.length}`);
    }
  }
};

/**
 * Phase 4: the sound of each song: by its codes, else from the list of its artist's tracks, else by a search of its title.
 */
export const fetchSound = async (
  songs: readonly Chosen[],
  rare: ReadonlySet<string>,
): Promise<Record<string, SoundFeatures>> => {
  const sound = readCache<Record<string, SoundFeatures | null>>('sound.json', {});
  const byCode = chunks(
    songs.filter(song => !(song.mbid in sound) && song.isrcs.length > 0),
    SOUND_BATCH / 2,
  );
  const failedByCode = new Set<string>();
  for (const [index, batch] of byCode.entries()) {
    try {
      const rows = await featuresOf(batch.flatMap(song => song.isrcs.slice(0, 2)));
      batch.forEach(song => {
        const found = soundOf(rows.filter(row => song.isrcs.includes(row.isrc ?? '')));
        if (found !== null) {
          sound[song.mbid] = found;
        }
      });
    } catch (error) {
      // Left out of the search too: a search that finds nothing would store null, and the codes would never be asked again.
      batch.forEach(song => failedByCode.add(song.mbid));
      failed('sound by code', error);
    }
    if ((index + 1) % SAVED_EVERY === 0 || index + 1 === byCode.length) {
      writeCache('sound.json', sound);
      say(`sound by code ${index + 1}/${byCode.length}`);
    }
  }
  const missing = (): Chosen[] => songs.filter(song => !(song.mbid in sound) && !failedByCode.has(song.mbid));
  await addListedSound(songs, missing(), sound);
  const searched = worthSearching(missing(), rare);
  for (const [index, song] of searched.entries()) {
    try {
      const ids = await searchIds(song);
      sound[song.mbid] = ids.length === 0 ? null : soundOf(await featuresOf(ids));
    } catch (error) {
      failed(`sound of ${song.title}`, error);
    }
    if ((index + 1) % SAVED_EVERY === 0 || index + 1 === searched.length) {
      writeCache('sound.json', sound);
      say(`sound by search ${index + 1}/${searched.length}`);
    }
  }
  return Object.fromEntries(
    Object.entries(sound).filter((entry): entry is [string, SoundFeatures] => entry[1] !== null),
  );
};

/** The words of a song on LRCLIB: by title, artist and length, else by a search. */
const lyricsOf = async (song: Chosen): Promise<LyricsRecord | null> => {
  const title = encodeURIComponent(song.title);
  const artist = encodeURIComponent(song.artist);
  const seconds = song.lengthMs === null ? '' : `&duration=${Math.round(song.lengthMs / 1000)}`;
  const exact = await getJson<LyricsRecord>(
    `${LRCLIB_API_URL}/get?track_name=${title}&artist_name=${artist}${seconds}`,
    LRCLIB_GAP,
  );
  if (exact !== null) {
    return exact;
  }
  const found = await getJson<LyricsRecord[]>(
    `${LRCLIB_API_URL}/search?track_name=${title}&artist_name=${artist}`,
    LRCLIB_GAP,
  );
  return (
    (found ?? []).find(
      record =>
        comparableTitle(record.trackName ?? '') === comparableTitle(song.title) &&
        sameArtist(song.artist, record.artistName ?? '') &&
        (song.lengthMs === null || Math.abs((record.duration ?? 0) * 1000 - song.lengthMs) <= 10_000),
    ) ?? null
  );
};

/** Phase 5: the words of each song, each in its own file of the cache, never anywhere else. */
export const fetchLyrics = async (songs: readonly Chosen[]): Promise<Record<string, LyricsState>> => {
  const states = readCache<Record<string, LyricsState>>('lyrics.json', {});
  const missing = songs.filter(song => states[song.mbid] === undefined);
  for (const [index, song] of missing.entries()) {
    try {
      const record = await lyricsOf(song);
      const text = record?.plainLyrics?.trim() ?? '';
      states[song.mbid] = record?.instrumental === true ? 'instrumental' : text === '' ? 'missing' : 'text';
      if (states[song.mbid] === 'text') {
        writeText(join(CACHE, 'lyrics', `${song.mbid}.txt`), text);
      }
    } catch (error) {
      failed(`lyrics of ${song.title}`, error);
    }
    if ((index + 1) % SAVED_EVERY === 0 || index + 1 === missing.length) {
      writeCache('lyrics.json', states);
      say(`lyrics ${index + 1}/${missing.length}`);
    }
  }
  return states;
};

/**
 * Phase 6: for each artist, the artists people listen to together with it, the closest first, each once. The lists are
 * kept whole, not cut to the atlas of one run: the merge keeps those in the atlas, so a larger atlas finds them too.
 */
export const fetchNeighbours = async (artistMbids: readonly string[]): Promise<Record<string, string[]>> => {
  const near = readCache<Record<string, string[]>>('similar.json', {});
  const missing = chunks(
    artistMbids.filter(mbid => near[mbid] === undefined),
    ARTISTS_PER_CALL,
  );
  for (const [index, batch] of missing.entries()) {
    const ids = batch.map(mbid => `artist_mbids=${mbid}`).join('&');
    try {
      const rows =
        (await getJson<SimilarArtistRow[]>(
          `${LISTENBRAINZ_LABS_URL}/similar-artists/json?${ids}&algorithm=${SIMILAR_ARTISTS_ALGORITHM}`,
          LB_GAP,
        )) ?? [];
      for (const mbid of batch) {
        near[mbid] = [
          ...new Set(
            rows
              .filter(row => row.reference_mbid === mbid && row.artist_mbid !== undefined && row.artist_mbid !== mbid)
              .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
              .map(row => row.artist_mbid ?? ''),
          ),
        ].slice(0, SIMILAR_KEPT);
      }
    } catch (error) {
      failed('neighbours', error);
    }
    if ((index + 1) % SAVED_EVERY === 0 || index + 1 === missing.length) {
      writeCache('similar.json', near);
      say(`neighbours ${index + 1}/${missing.length}`);
    }
  }
  return near;
};

/**
 * Phase 7: for each chosen recording, the year of the first release MusicBrainz knows of it, 100 recordings a search.
 * A recording it does not find, or finds with no date, is kept as null and not asked again.
 */
export const fetchYears = async (songs: readonly Chosen[]): Promise<Record<string, number | null>> => {
  const years = readCache<Record<string, number | null>>('years.json', {});
  const missing = chunks(
    songs.map(song => song.mbid).filter(mbid => !(mbid in years)),
    RECORDINGS_PER_SEARCH,
  );
  for (const [index, batch] of missing.entries()) {
    const query = encodeURIComponent(`rid:(${batch.join(' OR ')})`);
    try {
      const answer = await getJson<MusicBrainzRecordingSearch>(
        `${MUSICBRAINZ_API_URL}/recording?query=${query}&fmt=json&limit=${RECORDINGS_PER_SEARCH}`,
        MB_GAP,
      );
      if (!Array.isArray(answer?.recordings)) {
        throw new Error('the answer has no list of recordings');
      }
      Object.assign(years, yearsOf(batch, answer.recordings));
      writeCache('years.json', years);
      say(`years ${index + 1}/${missing.length}`);
    } catch (error) {
      failed('years', error);
    }
  }
  return years;
};
