/**
 * The phases of the atlas script that ask the open services. Each keeps what it learns in the cache after every
 * answer, so it can stop and start again; a request that fails is left out and asked again on the next run.
 */
import { join } from 'node:path';

import {
  ATLAS_PLAN,
  GENRE_FAMILIES,
  ITALIAN_TAGS,
  LISTENBRAINZ_API_URL,
  LISTENBRAINZ_LABS_URL,
  LRCLIB_API_URL,
  METADATA_BATCH,
  MUSICBRAINZ_API_URL,
  RECCOBEATS_API_URL,
  SIMILAR_ARTISTS_ALGORITHM,
  SOUND_BATCH,
  STYLE_KEY_PREFIX,
  STYLE_TAGS,
} from '@constants';
import { comparableTitle, sameArtist, soundOf } from '@helpers';
import type {
  FeaturesRow,
  LyricsRecord,
  OpenRecording,
  RadioRow,
  ReccoPage,
  ReccoTrack,
  RecordingMetadata,
  SimilarArtistRow,
  SoundFeatures,
} from '@models';

import type { Candidate, Chosen, LyricsState, MusicBrainzRecordingSearch, Radio } from './atlas-build.model';
import { CACHE, getJson, readCache, say, writeCache, writeText } from './net';
import { atlasRecordingOf, yearsOf } from './pick';

export const LB_GAP = 1100;
const RECCO_GAP = 1000;
const LRCLIB_GAP = 750;
/** MusicBrainz asks for one request a second at most. */
export const MB_GAP = 1100;
/** A pause between a query of Wikidata and the next is polite. */
export const WIKIDATA_GAP = 2000;
/** How many of an artist's closest artists the cache keeps, before the merge keeps those in the atlas. */
const SIMILAR_KEPT = 100;
const ARTISTS_PER_CALL = 10;
/** Recordings asked in one search of MusicBrainz: the most a page of its answer holds. */
const RECORDINGS_PER_SEARCH = 100;

/** Says on the terminal that a request failed, and goes on. */
export const failed = (what: string, error: unknown): void =>
  say(`${what}: ${error instanceof Error ? error.message : String(error)}`);

/** The items in groups of `size`, the last one maybe shorter. */
export const chunks = <T>(items: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, (index + 1) * size));

/** The radios of every genre, and the Italian radios of each family. */
const radios = (): Radio[] =>
  GENRE_FAMILIES.flatMap(family => [
    ...family.styles.flatMap(style =>
      (STYLE_TAGS[style] ?? []).map(tag => ({
        family: family.id,
        style: style.slice(STYLE_KEY_PREFIX.length),
        tags: [tag],
        count: ATLAS_PLAN.perStyle,
      })),
    ),
    ...(ITALIAN_TAGS[family.id] ?? []).map(tags => ({
      family: family.id,
      style: null,
      tags,
      count: ATLAS_PLAN.perItalianRadio,
    })),
  ]);

/**
 * The key of a radio's answer in the cache: its tags, how many songs it was asked for and the popularity window, so a
 * change of the window asks the radio again.
 *
 * @param radio The radio.
 * @param popularity The popularity percentiles it is asked for.
 * @returns The key.
 */
export const radioKey = (radio: Radio, popularity: { readonly from: number; readonly to: number }): string =>
  `${radio.tags.join('+')}#${radio.count * 2}#${popularity.from}-${popularity.to}`;

/** Phase 1: what each radio proposes, its most popular first, merged by recording. */
export const fetchCandidates = async (): Promise<Candidate[]> => {
  const answers = readCache<Record<string, RadioRow[]>>('radios.json', {});
  const all = radios();
  for (const [index, radio] of all.entries()) {
    const key = radioKey(radio, ATLAS_PLAN.popularity);
    if (answers[key] !== undefined) {
      continue;
    }
    const tags = radio.tags.map(tag => `tag=${encodeURIComponent(tag)}`).join('&');
    const { from, to } = ATLAS_PLAN.popularity;
    const url = `${LISTENBRAINZ_API_URL}/lb-radio/tags?${tags}&operator=AND&pop_begin=${from}&pop_end=${to}&count=${radio.count * 2}`;
    try {
      const rows = await getJson<unknown>(url, LB_GAP);
      if (Array.isArray(rows)) {
        answers[key] = rows as RadioRow[];
        writeCache('radios.json', answers);
      }
      say(`radio ${index + 1}/${all.length} ${key}: ${Array.isArray(rows) ? rows.length : 'no list'}`);
    } catch (error) {
      failed(`radio ${key}`, error);
    }
  }
  const merged = new Map<string, Candidate>();
  for (const radio of all) {
    const rows = [...(answers[radioKey(radio, ATLAS_PLAN.popularity)] ?? [])].sort(
      (a, b) => (b.percent ?? 0) - (a.percent ?? 0),
    );
    for (const row of rows.slice(0, radio.count)) {
      if (row.recording_mbid === undefined) {
        continue;
      }
      const known = merged.get(row.recording_mbid);
      merged.set(row.recording_mbid, {
        mbid: row.recording_mbid,
        popularity: Math.max(known?.popularity ?? 0, row.percent ?? 0),
        families: [...new Set([...(known?.families ?? []), radio.family])],
        styles: [...new Set([...(known?.styles ?? []), ...(radio.style === null ? [] : [radio.style])])],
        italianRadio: (known?.italianRadio ?? false) || radio.style === null,
      });
    }
  }
  return [...merged.values()];
};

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
      writeCache('metadata.json', known);
      say(`metadata ${index + 1}/${missing.length}`);
    } catch (error) {
      failed('metadata', error);
    }
  }
  return Object.fromEntries(
    Object.entries(known).filter((entry): entry is [string, OpenRecording] => entry[1] !== null),
  );
};

/** The ids of ReccoBeats for a song it does not find by its code: a search by title, kept when the artist matches. */
const searchIds = async (song: Chosen): Promise<string[]> => {
  const url = `${RECCOBEATS_API_URL}/track/search?searchText=${encodeURIComponent(song.title)}&size=50`;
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

/** Phase 4: the sound of each song, by its codes, else by a search of its title. */
export const fetchSound = async (songs: readonly Chosen[]): Promise<Record<string, SoundFeatures>> => {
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
      writeCache('sound.json', sound);
      say(`sound by code ${index + 1}/${byCode.length}`);
    } catch (error) {
      // Left out of the search too: a search that finds nothing would store null, and the codes would never be asked again.
      batch.forEach(song => failedByCode.add(song.mbid));
      failed('sound by code', error);
    }
  }
  const searched = songs.filter(song => !(song.mbid in sound) && !failedByCode.has(song.mbid));
  for (const [index, song] of searched.entries()) {
    try {
      const ids = await searchIds(song);
      sound[song.mbid] = ids.length === 0 ? null : soundOf(await featuresOf(ids));
      writeCache('sound.json', sound);
      say(`sound by search ${index + 1}/${searched.length}: ${sound[song.mbid] === null ? 'none' : 'found'}`);
    } catch (error) {
      failed(`sound of ${song.title}`, error);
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
      writeCache('lyrics.json', states);
      if ((index + 1) % 25 === 0 || index + 1 === missing.length) {
        say(`lyrics ${index + 1}/${missing.length}`);
      }
    } catch (error) {
      failed(`lyrics of ${song.title}`, error);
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
      writeCache('similar.json', near);
      say(`neighbours ${index + 1}/${missing.length}`);
    } catch (error) {
      failed('neighbours', error);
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
