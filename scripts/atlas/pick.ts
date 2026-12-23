/**
 * The choices of the script that builds the atlas, with no network: which candidates become songs, the year of each,
 * which songs the readers still have to rate, and the file.
 */
import {
  AREA_LANGUAGES,
  ATLAS_PLAN,
  FAMILY_TAGS,
  GENRE_FAMILIES,
  MOODS,
  STYLE_KEY_PREFIX,
  STYLE_TAGS,
} from '@constants';
import { comparableTitle, isAlternate, isSongLength, isSpecialTitle, recordingOf } from '@helpers';
import type {
  AtlasFile,
  AtlasFileArtist,
  AtlasFileSong,
  FamilyId,
  Lyrics,
  OpenRecording,
  RecordingMetadata,
  SoundFeatures,
} from '@models';

import type {
  ArtistTag,
  Candidate,
  Chosen,
  KnownArtist,
  KnownRecording,
  KnownSong,
  LyricsState,
  MergeInput,
  MusicBrainzRecording,
  Rating,
  SeedArtist,
  SongRecording,
  SongToRead,
  TopRecordingRow,
  WikidataAnswer,
} from './atlas-build.model';

const CREDITS =
  'Songs and artists: MusicBrainz and ListenBrainz (CC0; genre tags CC BY-NC-SA 3.0). Sound: ReccoBeats. ' +
  'Moods: estimated by a language model, which read the words on LRCLIB and kept only the levels.';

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
 * Whether a tag holds a genre's tag as whole words, as "gothic metal" holds "metal" and "pop rock" holds "rock"; a hyphen
 * counts as a space, so "hip-hop" holds "hip hop".
 */
const holds = (tag: string, genre: string): boolean =>
  ` ${tag.replaceAll('-', ' ')} `.includes(` ${genre.replaceAll('-', ' ')} `);

/**
 * The families and genres of an artist, from the tags people gave it on MusicBrainz: a tag counts when it was given at
 * least a share of the times of the artist's most given tag. A genre's own tag gives the genre and its family; a tag
 * that holds a family's tag or one of its genres' tags gives the family, as "gothic metal" gives metal.
 *
 * @param tags The artist's tags, with how many people gave each.
 * @returns Its families and genres, such as rock and hardRock for Queen; none when no tag matches.
 */
export const genresOfTags = (tags: readonly ArtistTag[]): Pick<SeedArtist, 'families' | 'styles'> => {
  const most = Math.max(0, ...tags.map(tag => tag.count));
  const kept = new Set(
    tags
      .filter(tag => tag.count > 0 && tag.count >= most * ATLAS_PLAN.artistTagShare)
      .map(tag => tag.tag.toLowerCase()),
  );
  const families: FamilyId[] = [];
  const styles: string[] = [];
  for (const family of GENRE_FAMILIES) {
    const own = family.styles.filter(style => (STYLE_TAGS[style] ?? []).some(tag => kept.has(tag)));
    const names = [FAMILY_TAGS[family.id], ...family.styles.flatMap(style => STYLE_TAGS[style] ?? [])];
    if (own.length > 0 || [...kept].some(tag => names.some(name => holds(tag, name)))) {
      families.push(family.id);
      styles.push(...own.map(style => style.slice(STYLE_KEY_PREFIX.length)));
    }
  }
  return { families, styles };
};

/**
 * The famous artists the atlas starts from: so many from Italy, in Wikidata's order, then so many others. An artist
 * ListenBrainz does not know, with no genre among its tags, or not from Italy for the Italian list, is left out.
 *
 * @param italianIds The MusicBrainz ids of the Italian artists Wikidata found, the most linked first.
 * @param allIds The same for every country.
 * @param known What ListenBrainz says of each artist.
 * @returns The artists, each once, the Italian ones first.
 */
export const seedArtists = (
  italianIds: readonly string[],
  allIds: readonly string[],
  known: Readonly<Record<string, KnownArtist | null>>,
): SeedArtist[] => {
  const seeds: SeedArtist[] = [];
  const fromWikidataItaly = new Set(italianIds);
  const take = (ids: readonly string[], count: number, fromItaly: boolean): void => {
    const start = seeds.length;
    for (const mbid of ids) {
      const artist = known[mbid];
      // Wikidata names the Italian artists: an area MusicBrainz gives as a city, or none, does not say otherwise.
      const language: Lyrics | undefined = AREA_LANGUAGES[artist?.area ?? ''];
      const italian = language === 'it' || (language === undefined && fromWikidataItaly.has(mbid));
      const genres = genresOfTags(artist?.tags ?? []);
      if (
        seeds.length - start < count &&
        artist !== undefined &&
        artist !== null &&
        (italian || !fromItaly) &&
        genres.families.length > 0 &&
        !seeds.some(seed => seed.mbid === mbid)
      ) {
        seeds.push({ mbid, name: artist.name, italian, ...genres });
      }
    }
  };
  take(italianIds, ATLAS_PLAN.artists.italian, true);
  take(allIds, ATLAS_PLAN.artists.international, false);
  return seeds;
};

/**
 * The recordings of an artist, each once, the most listened first.
 *
 * @param rows What ListenBrainz's popularity gave.
 * @returns The ids of the recordings.
 */
export const mostListened = (rows: readonly TopRecordingRow[]): string[] => {
  const listens = new Map<string, number>();
  for (const row of rows) {
    if (row.recording_mbid !== undefined) {
      listens.set(row.recording_mbid, Math.max(listens.get(row.recording_mbid) ?? 0, row.total_listen_count ?? 0));
    }
  }
  return [...listens].sort((a, b) => b[1] - a[1]).map(([mbid]) => mbid);
};

/**
 * The best known songs of an artist: its recordings in the order given, each song once, without other versions, odd
 * lengths, or titles that are no song.
 *
 * @param ranked The ids of the artist's recordings, the most listened first.
 * @param metadata The details of the recordings, by id.
 * @param count How many songs to keep.
 * @param known The songs of the artist already kept, whose titles are not taken again.
 * @returns The ids of the songs kept.
 */
export const hitsOf = (
  ranked: readonly string[],
  metadata: Readonly<Record<string, OpenRecording>>,
  count: number,
  known: readonly KnownRecording[] = [],
): string[] => {
  const titles = new Set(known.flatMap(song => song.titles.map(comparableTitle)));
  const hits: string[] = [];
  for (const mbid of ranked) {
    const recording = metadata[mbid];
    const title = recording === undefined ? '' : comparableTitle(recording.title);
    if (
      recording !== undefined &&
      !isAlternate(recording.title) &&
      isSongLength(recording.lengthMs) &&
      !isSpecialTitle(recording.title) &&
      !titles.has(title)
    ) {
      titles.add(title);
      hits.push(mbid);
    }
  }
  return hits.slice(0, Math.max(0, count));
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
 * The songs for the readers: those with a sound that no reader has rated yet, whether their words were found or not.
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
): SongToRead[] =>
  chosen.flatMap(song => {
    const heard = sound[song.mbid];
    return heard === undefined || heard === null || ratings[song.mbid] !== undefined
      ? []
      : [
          {
            id: song.mbid,
            title: song.title,
            artist: song.artist,
            year: song.year,
            genres: song.styles.length > 0 ? song.styles : song.families,
            sound: soundRow(heard),
            words: lyrics[song.mbid] === 'text',
          },
        ];
  });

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
      m: rating?.v.length === MOODS.length ? rating.v : '',
      c: rating?.c ?? 0,
      i: song.isrcs[0] ?? '',
    };
  });
  return { version: '', built, credits: CREDITS, artists: withNear, songs: rows };
};
