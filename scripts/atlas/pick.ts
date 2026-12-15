/**
 * The choices of the script that builds the atlas, with no network: which candidates become songs, the year of each,
 * which songs the readers of the words still have to read, and the file.
 */
import { AREA_LANGUAGES, MOODS } from '@constants';
import { comparableTitle, isAlternate, isSongLength, isSpecialTitle, recordingOf } from '@helpers';
import type {
  AtlasFile,
  AtlasFileArtist,
  AtlasFileSong,
  OpenRecording,
  RecordingMetadata,
  SoundFeatures,
} from '@models';

import type { Candidate, Chosen, LyricsState, MergeInput, MusicBrainzRecording, Rating } from './atlas-build.model';

const CREDITS =
  'Songs and artists: MusicBrainz and ListenBrainz (CC0; genre tags CC BY-NC-SA 3.0). Sound: ReccoBeats. ' +
  'Words read from LRCLIB by readers who kept only the levels.';

/** How many artists of the atlas each artist lists as its neighbours, the closest first. */
const NEAR_KEPT = 15;

const union = <T>(a: readonly T[], b: readonly T[]): T[] => [...new Set([...a, ...b])];

/** Whether a song is by an Italian artist: by the country of the artist, or by an Italian radio when it is unknown. */
const isItalian = (area: string, italianRadio: boolean): boolean => {
  const language = AREA_LANGUAGES[area];
  return language === 'it' || (language === undefined && italianRadio);
};

/** Songs with a code first, since the sound is found by it, then the more popular. */
const byPriority = (a: Chosen, b: Chosen): number =>
  Number(b.isrcs.length > 0) - Number(a.isrcs.length > 0) || b.popularity - a.popularity;

/** The candidates as songs: their details, no other versions, no odd lengths, one entry per song and artist. */
const songsOf = (candidates: readonly Candidate[], metadata: Readonly<Record<string, OpenRecording>>): Chosen[] => {
  const songs = new Map<string, Chosen>();
  for (const candidate of candidates) {
    const recording = metadata[candidate.mbid];
    if (recording === undefined || isAlternate(recording.title) || !isSongLength(recording.lengthMs)) {
      continue;
    }
    const key = `${comparableTitle(recording.title)}|${recording.artistMbid}`;
    const known = songs.get(key);
    const italian = isItalian(recording.area, candidate.italianRadio);
    songs.set(
      key,
      known === undefined
        ? {
            ...recording,
            popularity: candidate.popularity,
            families: candidate.families,
            styles: candidate.styles,
            italian,
          }
        : {
            ...known,
            isrcs: union(known.isrcs, recording.isrcs),
            popularity: Math.max(known.popularity, candidate.popularity),
            families: union(known.families, candidate.families),
            styles: union(known.styles, candidate.styles),
            italian: known.italian || italian,
          },
    );
  }
  return [...songs.values()];
};

/**
 * Every candidate that is a song, once: those with a code first, then the more popular.
 *
 * @param candidates What the radios proposed.
 * @param metadata The details of the recordings, by id.
 * @returns The chosen songs.
 */
export const choose = (candidates: readonly Candidate[], metadata: Readonly<Record<string, OpenRecording>>): Chosen[] =>
  [...songsOf(candidates, metadata)].sort(byPriority);

/**
 * A recording for the atlas: as the page reads it, with the year of the release ListenBrainz names. That release is
 * often a reissue, so the page leaves the year unknown; the merge takes the earlier of it and the first release that
 * MusicBrainz knows.
 *
 * @param mbid Its MusicBrainz id.
 * @param metadata Its details from ListenBrainz.
 * @returns The recording, or null without a title or an artist.
 */
export const atlasRecordingOf = (mbid: string, metadata: RecordingMetadata): OpenRecording | null => {
  const recording = recordingOf(mbid, metadata);
  return recording === null ? null : { ...recording, year: metadata.release?.year ?? null };
};

/**
 * The year of a date of MusicBrainz.
 *
 * @param date A date as YYYY, YYYY-MM or YYYY-MM-DD, such as '1974-10-11'.
 * @returns The year, such as 1974; null for no date, or one written another way.
 */
export const yearOf = (date: string | undefined): number | null => {
  const year = /^(\d{4})(?:-\d{2}){0,2}$/.exec(date ?? '')?.[1];
  return year === undefined ? null : Number(year);
};

/**
 * The year of the first release of each recording asked, from a search of MusicBrainz.
 *
 * @param asked The ids asked.
 * @param recordings The recordings the search found.
 * @returns The year of each id asked; null for a recording not found, or found with no date.
 */
export const yearsOf = (
  asked: readonly string[],
  recordings: readonly MusicBrainzRecording[],
): Record<string, number | null> => {
  const found = new Map(recordings.map(recording => [recording.id, yearOf(recording['first-release-date'])]));
  return Object.fromEntries(asked.map(mbid => [mbid, found.get(mbid) ?? null]));
};

/**
 * The songs for the readers of the words: those with a sound and words that no reader has rated yet.
 *
 * @param chosen The chosen songs.
 * @param sound Their sound, null when none was found.
 * @param lyrics What LRCLIB had for each.
 * @param ratings What the readers said, by id.
 * @returns The songs to read, in the order they were chosen.
 */
export const toRead = (
  chosen: readonly Chosen[],
  sound: Readonly<Record<string, SoundFeatures | null>>,
  lyrics: Readonly<Record<string, LyricsState>>,
  ratings: Readonly<Record<string, Rating>>,
): Chosen[] =>
  chosen.filter(
    song =>
      sound[song.mbid] !== undefined &&
      sound[song.mbid] !== null &&
      lyrics[song.mbid] === 'text' &&
      ratings[song.mbid] === undefined,
  );

/** The sound in hundredths, and the key as 0 or 1. */
const soundRow = (sound: SoundFeatures): number[] => [
  ...[
    sound.valence,
    sound.energy,
    sound.danceability,
    sound.acousticness,
    sound.instrumentalness,
    sound.speechiness,
  ].map(value => Math.round(value * 100)),
  sound.mode,
];

/**
 * The earlier of two years of a song, either of which may be unknown. Each is the year of a release that holds the song,
 * so the song is at least as old as the earlier: a remaster or a reissue only ever makes a year later.
 *
 * @param first A year, such as the first release MusicBrainz knows of the recording.
 * @param second Another year, such as that of the release ListenBrainz names.
 * @returns The earlier year, such as 1962 for 2020 and 1962; null when neither is known.
 */
const earlierYear = (first: number | null | undefined, second: number | null | undefined): number | null => {
  const known = [first, second].filter((year): year is number => typeof year === 'number');
  return known.length === 0 ? null : Math.min(...known);
};

/**
 * The atlas: every chosen song that has a sound, with its artists and, for each artist, the artists of the atlas that
 * people listen to with it.
 *
 * @param input What the phases saved.
 * @param built The day, as YYYY-MM-DD.
 * @returns The file, with its version still empty: the caller names it by its content.
 */
export const assemble = (input: MergeInput, built: string): AtlasFile => {
  const songs = input.chosen.filter(
    song =>
      input.sound[song.mbid] !== undefined && !isSpecialTitle(song.title) && input.ratings[song.mbid]?.harm !== true,
  );
  // One artist per id and credit: two artists with one name stay apart, and each song keeps its own credit, a duet too.
  const keyOf = (song: Chosen): string => `${song.artistMbid}|${song.artist}`;
  const artists: AtlasFileArtist[] = [];
  const artistIndex = new Map<string, number>();
  for (const song of songs) {
    if (!artistIndex.has(keyOf(song))) {
      artistIndex.set(keyOf(song), artists.length);
      artists.push({ n: song.artist, id: song.artistMbid, near: [] });
    }
  }
  const byMbid = new Map<string, number[]>();
  artists.forEach((artist, index) => byMbid.set(artist.id, [...(byMbid.get(artist.id) ?? []), index]));
  // The closest artists that are in the atlas, each once, under every credit the atlas has for them.
  const nearOf = (mbid: string): number[] =>
    [...new Set(input.neighbours[mbid] ?? [])]
      .filter(other => other !== mbid && byMbid.has(other))
      .slice(0, NEAR_KEPT)
      .flatMap(other => byMbid.get(other) ?? []);
  const withNear = artists.map(artist => ({ ...artist, near: nearOf(artist.id) }));
  const rows: AtlasFileSong[] = songs.map(song => {
    const rating = input.ratings[song.mbid];
    const instrumental = input.lyrics[song.mbid] === 'instrumental' || rating?.l === 'none';
    const language = rating?.l ?? AREA_LANGUAGES[song.area] ?? '';
    return {
      t: song.title,
      a: artistIndex.get(keyOf(song)) ?? 0,
      y: earlierYear(input.years[song.mbid], song.year),
      l: instrumental ? 'none' : ['it', 'en', 'es', 'fr', 'de'].includes(language) ? language : '',
      f: song.families,
      s: song.styles,
      snd: soundRow(input.sound[song.mbid] as SoundFeatures),
      m: !instrumental && rating !== undefined && rating.v.length === MOODS.length ? rating.v : '',
      c: instrumental ? 0 : (rating?.c ?? 0),
      i: song.isrcs[0] ?? '',
    };
  });
  return { version: '', built, credits: CREDITS, artists: withNear, songs: rows };
};
