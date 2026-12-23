/**
 * The choices of the script that builds the atlas about its songs, with no network: which candidates become songs, the
 * year of each, and what goes into the atlas.
 */
import { AREA_LANGUAGES, ATLAS_PLAN, MOODS, WIKIDATA_STYLES } from '@constants';
import { comparableTitle, isAlternate, isSongLength, isSpecialTitle, namesSuicide, recordingOf } from '@helpers';
import type { OpenRecording, RecordingMetadata, SoundFeatures } from '@models';

import type {
  AtlasArtist,
  AtlasRow,
  Candidate,
  Chosen,
  KnownRecording,
  KnownSong,
  MergeInput,
  MusicBrainzRecording,
  PickedSong,
  SeedArtist,
  SongRecording,
  TopRecordingRow,
  WikidataAnswer,
} from './atlas-build.model';
import { isLatin } from './pick-artists';

const union = <T>(a: readonly T[], b: readonly T[]): T[] => [...new Set([...a, ...b])];

/** Songs with a code first, since the sound is found by it, then the more listened. */
const byPriority = (a: Chosen, b: Chosen): number =>
  Number(b.isrcs.length > 0) - Number(a.isrcs.length > 0) || b.listens - a.listens;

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
    songs.set(
      key,
      known === undefined
        ? {
            ...recording,
            listens: candidate.listens,
            listeners: candidate.listeners,
            famous: candidate.famous,
            families: candidate.families,
            styles: candidate.styles,
            italian: candidate.italian,
          }
        : {
            ...known,
            isrcs: union(known.isrcs, recording.isrcs),
            listens: Math.max(known.listens, candidate.listens),
            listeners: Math.max(known.listeners, candidate.listeners),
            famous: known.famous || candidate.famous,
            families: union(known.families, candidate.families),
            styles: union(known.styles, candidate.styles),
            italian: known.italian || candidate.italian,
          },
    );
  }
  return [...songs.values()];
};

/**
 * Every candidate that is a song, once: those with a code first, then the more listened.
 *
 * @param candidates The songs of the atlas before, then those of the artists.
 * @param metadata The details of the recordings, by id.
 * @returns The chosen songs.
 */
export const choose = (candidates: readonly Candidate[], metadata: Readonly<Record<string, OpenRecording>>): Chosen[] =>
  [...songsOf(candidates, metadata)].sort(byPriority);

/**
 * Whether two comparable titles differ by one letter at most: a slip of who wrote one, or the song in a sister language.
 * Two numbers are two works, as Symphony No. 5 and No. 6.
 */
const nearlySame = (a: string, b: string): boolean => {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (short.length < 6 || long.length - short.length > 1) {
    return a === b;
  }
  let start = 0;
  while (start < short.length && short[start] === long[start]) {
    start += 1;
  }
  let end = 0;
  while (end < short.length - start && short.at(-1 - end) === long.at(-1 - end)) {
    end += 1;
  }
  return long.length - start - end <= 1 && !/\d/.test(short.charAt(start) + long.charAt(start));
};

/** How many times ListenBrainz counted a recording. */
const listensOf = (row: TopRecordingRow): number => row.total_listen_count ?? 0;

/** How many people it counted a recording from. */
const listenersOf = (row: TopRecordingRow): number => row.total_user_count ?? 0;

/** The most listened recording first. */
export const byListens = (a: TopRecordingRow, b: TopRecordingRow): number => listensOf(b) - listensOf(a);

/**
 * How many times ListenBrainz counted a song, and from how many people: the most of any recording with one of its titles.
 *
 * @param titles The titles of the song.
 * @param rows The recordings of its artist, from ListenBrainz's popularity.
 * @returns The listens and the listeners; 0 when none of those recordings is the song.
 */
export const heardUnderTitles = (
  titles: readonly string[],
  rows: readonly TopRecordingRow[],
): Pick<PickedSong, 'listens' | 'listeners'> => {
  const wanted = new Set(titles.map(comparableTitle));
  const own = rows.filter(row => wanted.has(comparableTitle(row.recording_name ?? '')));
  return { listens: Math.max(0, ...own.map(listensOf)), listeners: Math.max(0, ...own.map(listenersOf)) };
};

/**
 * The most listened songs of an artist, each once: see `ATLAS_PLAN.listened`. Left out: songs where it is a guest, other
 * versions, two songs in one track, odd lengths, and titles that are no song.
 *
 * @param artist The artist.
 * @param rows Its recordings, from ListenBrainz's popularity, the most listened first.
 * @param known The songs of the artist already taken, which are not taken again.
 * @returns The songs, the most listened first.
 */
export const mostListened = (
  artist: Pick<SeedArtist, 'mbid' | 'italian' | 'rare'>,
  rows: readonly TopRecordingRow[],
  known: readonly Pick<KnownRecording, 'titles'>[] = [],
): PickedSong[] => {
  const { italian, genre, others, most } = ATLAS_PLAN.listened;
  const other = artist.italian ? italian : others;
  const rule = artist.rare ? genre : other;
  const titles = known.flatMap(song => song.titles.map(comparableTitle));
  const picked: PickedSong[] = [];
  for (const row of rows) {
    const name = row.recording_name ?? '';
    const title = comparableTitle(name);
    const listens = listensOf(row);
    if (listens < rule.listens || picked.length >= (listens >= rule.hit ? most : rule.kept)) {
      break;
    }
    if (
      row.recording_mbid !== undefined &&
      row.artist_mbids?.[0] === artist.mbid &&
      title !== '' &&
      !isAlternate(name) &&
      !isSpecialTitle(name) &&
      !name.includes(' / ') &&
      isSongLength(row.length ?? null) &&
      !titles.some(other => nearlySame(other, title))
    ) {
      titles.push(title);
      picked.push({ mbid: row.recording_mbid, listens, listeners: listenersOf(row) });
    }
  }
  return picked;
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
 * The titles of a song, one for each way some language writes it. A single named by its two sides, such as
 * "Albachiara/Fegato, fegato spappolato", also has the title of each.
 */
const titlesOf = (labels: readonly string[]): string[] => {
  const titles = new Map<string, string>();
  for (const label of labels) {
    const sides = label.split('/').map(side => side.trim());
    const twoSided = sides.length === 2 && sides.every(side => /\p{L}{2}/u.test(side));
    for (const title of [label.trim(), ...(twoSided ? sides : [])]) {
      if (title !== '' && !isAlternate(title) && !titles.has(comparableTitle(title))) {
        titles.set(comparableTitle(title), title);
      }
    }
  }
  return [...titles.values()];
};

/**
 * The songs of each artist asked, from an answer of Wikidata, those with the most articles first.
 *
 * @param mbids The MusicBrainz ids of the artists asked.
 * @param answer The answer.
 * @returns The songs of each artist; none for an artist with no song that has an article.
 * @throws {Error} When the answer holds no list: an empty one would be kept as if the artists had no songs.
 */
export const songsOfAnswer = (mbids: readonly string[], answer: WikidataAnswer | null): Record<string, KnownSong[]> => {
  const rows = answer?.results?.bindings;
  if (!Array.isArray(rows)) {
    throw new Error('the answer has no list of songs');
  }
  const songs: Record<string, KnownSong[]> = Object.fromEntries(mbids.map(mbid => [mbid, []]));
  for (const row of (answer as WikidataAnswer).results?.bindings ?? []) {
    const id = row.song?.value?.split('/').at(-1);
    const titles = titlesOf((row.titles?.value ?? '').split('\t'));
    if (id !== undefined && titles.length > 0) {
      const year = row.year?.value === undefined ? null : Number(row.year.value);
      songs[row.mbid?.value ?? '']?.push({ id, titles, articles: Number(row.n?.value ?? 0), year });
    }
  }
  return Object.fromEntries(
    Object.entries(songs).map(([mbid, own]) => [mbid, own.sort((a, b) => b.articles - a.articles)]),
  );
};

/**
 * What MusicBrainz knows of each song asked: its plain recordings, without live and other versions or odd lengths.
 *
 * @param songs The songs asked, of one artist.
 * @param recordings The recordings of the artist the search found.
 * @returns For each song its recording on the most releases, or null when no recording has one of its titles.
 */
export const recordingsOfSongs = (
  songs: readonly KnownSong[],
  recordings: readonly MusicBrainzRecording[],
): (SongRecording | null)[] => {
  const plain = recordings.filter(
    ({ title, disambiguation, length }) =>
      !isAlternate(title ?? '') && !isAlternate(`(${disambiguation ?? ''})`) && isSongLength(length ?? null),
  );
  const releasesOf = (recording: MusicBrainzRecording): number => recording.releases?.length ?? 0;
  return songs.map(song => {
    const titles = new Set(song.titles.map(comparableTitle));
    const own = plain
      .filter(recording => titles.has(comparableTitle(recording.title ?? '')))
      .sort((a, b) => releasesOf(b) - releasesOf(a));
    const [best] = own;
    const credits = best?.['artist-credit'] ?? [];
    return best?.id === undefined
      ? null
      : {
          mbid: best.id,
          title: best.title ?? '',
          artist: credits.map(({ name, joinphrase }) => `${name ?? ''}${joinphrase ?? ''}`).join(''),
          artistMbid: credits[0]?.artist?.id ?? '',
          lengthMs: best.length ?? null,
          releases: own.reduce((sum, recording) => sum + releasesOf(recording), 0),
          isrcs: [...new Set(own.flatMap(recording => recording.isrcs ?? []))],
          year: own.map(recording => yearOf(recording['first-release-date'])).reduce(earlierYear, null),
        };
  });
};

/**
 * The best known songs of an artist: those with the most articles on Wikipedia, then those on the most releases. A song
 * MusicBrainz does not know is left out, and so is one with the recording of a song already taken.
 *
 * @param songs The artist's songs with an article.
 * @param recordingOf What MusicBrainz knows of a song: null, or undefined when it was not asked.
 * @param count How many songs to keep.
 * @returns The songs kept, each with its recording and the earlier of the years the two sources give.
 */
export const bestKnown = (
  songs: readonly KnownSong[],
  recordingOf: (song: KnownSong) => SongRecording | null | undefined,
  count: number,
): KnownRecording[] => {
  const taken = new Set<string>();
  return songs
    .flatMap(song => {
      const recording = recordingOf(song);
      return recording === null || recording === undefined ? [] : [{ song, recording }];
    })
    .sort((a, b) => b.song.articles - a.song.articles || b.recording.releases - a.recording.releases)
    .filter(({ recording: { mbid } }) => !taken.has(mbid) && taken.add(mbid))
    .slice(0, count)
    .map(({ song, recording }) => ({
      ...recording,
      titles: song.titles,
      year: earlierYear(song.year, recording.year),
    }));
};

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
 * The songs whose sound, not found by a code, is looked for by the title, which is slow: those of the Italian artists and
 * of the artists of a genre with few, the hits, and so many of each of the others.
 *
 * @param songs The songs with no sound, those that matter most first.
 * @param rare The ids of the artists of a genre with few.
 * @returns The songs to look for.
 */
export const worthSearching = (songs: readonly Chosen[], rare: ReadonlySet<string>): Chosen[] => {
  const { others, uncoded } = ATLAS_PLAN.listened;
  const taken = new Map<string, number>();
  return songs.filter(({ italian, artistMbid, listens }) => {
    const before = taken.get(artistMbid) ?? 0;
    taken.set(artistMbid, before + 1);
    return italian || rare.has(artistMbid) || listens >= others.hit || before < uncoded;
  });
};

/** The name of an artist from its songs: the credit most of them have, the shortest of those. */
const nameOf = (songs: readonly Chosen[]): string => {
  const credits = songs.map(song => song.artist);
  const times = (credit: string): number => credits.filter(other => other === credit).length;
  return [...new Set(credits)].sort((a, b) => times(b) - times(a) || a.length - b.length)[0] as string;
};

/** Whether at least half of the songs with words are in Italian: by an Italian songwriter people mean one who is. */
const singsInItalian = (rows: readonly AtlasRow[]): boolean => {
  const sung = rows.filter(({ language }) => language !== 'none');
  return sung.filter(({ language }) => language === 'it').length >= sung.length / 2;
};

/** The notes on a recording that titles carry in brackets and nobody says: "(2019 remaster)", "(radio edit)", "(’96)". */
const RECORDING_NOTES =
  /\s*[([](?:(?:\d{4} )?(?:digital(?:ly)? )?remaster(?:ed)?(?: \d{4})?|(?:(?:radio|single|album|video|7[″"]) )?edit|stereo|mono|\d{4}|[’'‘]\d\d)[)\]]/giu;

/** A title as people say it, without {@link RECORDING_NOTES}: the page shows it, and looks for it on Spotify. */
const shownTitle = (title: string): string => title.replace(RECORDING_NOTES, '').trim() || title;

/**
 * The artists of the atlas, each with its chosen songs that have a sound, the most listened first. A song is left out
 * when its title is that of no song, when it is only speech, or with suicide or self-harm at its centre or in its title;
 * and so is an artist with many of those: see `ATLAS_PLAN.leftOut`.
 *
 * @param input What the phases saved.
 * @returns The artists.
 */
export const assemble = (input: MergeInput): AtlasArtist[] => {
  const byArtist = new Map<string, Chosen[]>();
  for (const song of input.chosen) {
    if (input.sound[song.mbid] !== undefined && !isSpecialTitle(song.title) && !namesSuicide(song.title)) {
      byArtist.set(song.artistMbid, [...(byArtist.get(song.artistMbid) ?? []), song]);
    }
  }
  const { leftOut } = ATLAS_PLAN;
  const isHarmful = (song: Chosen): boolean => input.ratings[song.mbid]?.harm === true;
  const isSpeech = (song: Chosen, least: number): boolean =>
    (input.sound[song.mbid] as SoundFeatures).speechiness >= least;
  for (const [id, songs] of byArtist) {
    const safe = songs.filter(song => !isHarmful(song) && !isSpeech(song, leftOut.speech.track));
    const isMany = (some: readonly Chosen[]): boolean =>
      some.length >= leftOut.songs && some.length >= leftOut.share * songs.length;
    const spoken = songs.filter(song => isSpeech(song, leftOut.speech.likely));
    if (safe.length === 0 || isMany(songs.filter(isHarmful)) || isMany(spoken)) {
      byArtist.delete(id);
    } else {
      byArtist.set(id, safe);
    }
  }
  const rowOf = (song: Chosen, name: string): AtlasRow => {
    const rating = input.ratings[song.mbid];
    const sound = input.sound[song.mbid] as SoundFeatures;
    // LRCLIB, the readers and the sound are each wrong at times: nobody sings when two of them say so.
    const silent = [input.lyrics[song.mbid] === 'instrumental', rating?.l === 'none', sound.instrumentalness >= 0.5];
    const language = input.languages[song.mbid] ?? rating?.l ?? AREA_LANGUAGES[song.area] ?? '';
    return {
      title: shownTitle(song.title),
      // A credit in another script is given as the artist's name, in Latin letters.
      credit: isLatin(song.artist) ? song.artist : name,
      year: earlierYear(input.years[song.mbid], song.year),
      language: silent.filter(Boolean).length >= 2 ? 'none' : language,
      sound,
      levels: rating?.v.length === MOODS.length ? rating.v : '',
      known: rating?.c ?? 0,
      isrc: song.isrcs[0] ?? '',
      listeners: song.listeners,
      famous: song.famous,
    };
  };
  return [...byArtist].map(([id, songs]) => {
    const known = input.artists[id];
    const own = known === undefined || known.families.length === 0;
    const name = known?.name ?? nameOf(songs);
    const rows = [...songs].sort((a, b) => b.listens - a.listens).map(song => rowOf(song, name));
    const styles = own ? [...new Set(songs.flatMap(song => song.styles))] : known.styles;
    return {
      id,
      name,
      families: own ? [...new Set(songs.flatMap(song => song.families))] : known.families,
      styles: singsInItalian(rows) ? styles : styles.filter(style => style !== WIKIDATA_STYLES.songwriters),
      listens: known?.listens ?? 0,
      near: input.neighbours[id] ?? [],
      songs: rows,
    };
  });
};
