import { AREA_LANGUAGES, MOODS, SAD_WORDS, SOUND_FEATURES, WORDS_DIGITS_PER_LEVEL } from '@constants';
import type { AtlasFile, AtlasSong, Decade, FamilyId, Language, OpenRecording, SoundFeatures } from '@models';

import { isDecade, isLyrics } from './details.helper';
import { isFamilyId } from './genres.helper';
import { fusedLevels, moodConfidence, soundReading, wordsTrust } from './song-mood.helper';

/**
 * The decade of a year, or null when the page does not offer it.
 *
 * @param year A year, or null.
 * @returns The decade, such as 1990 for 1995.
 */
export const decadeOf = (year: number | null): Decade | null => {
  const decade = year === null ? null : Math.floor(year / 10) * 10;
  return isDecade(decade) ? decade : null;
};

/**
 * The sound of a song as the atlas keeps it: seven numbers in hundredths, and the key as 0 or 1.
 *
 * @param row Valence, energy, danceability, acousticness, instrumentalness, speechiness, mode.
 * @returns The features, or null when a number is missing.
 */
export const soundOfRow = (row: readonly number[]): SoundFeatures | null => {
  if (row.length < SOUND_FEATURES.length) {
    return null;
  }
  // The row has every feature, in the order of SOUND_FEATURES.
  const share = (feature: number): number => (row[feature] as number) / 100;
  return {
    valence: share(0),
    energy: share(1),
    danceability: share(2),
    acousticness: share(3),
    instrumentalness: share(4),
    speechiness: share(5),
    mode: row[6] as number,
  };
};

/**
 * The songs of the atlas, with the mood of each from its sound and from its words, as much as a person reading the
 * page in this language can trust them, and whether its words are clearly down or sad ({@link SAD_WORDS}).
 *
 * @param file The atlas.
 * @param language The language of the page.
 * @returns The songs; a row with no artist or no sound is left out.
 */
export const atlasSongs = (file: AtlasFile, language: Language): AtlasSong[] =>
  file.songs.flatMap(row => {
    const artist = file.artists[row.a];
    const sound = soundOfRow(row.snd);
    if (artist === undefined || sound === null) {
      return [];
    }
    const lyrics = isLyrics(row.l) ? row.l : null;
    const words =
      row.m.length === MOODS.length ? [...row.m].map(digit => Number(digit) / WORDS_DIGITS_PER_LEVEL) : null;
    const trust = words === null ? 0 : wordsTrust(row.c, lyrics, language);
    return [
      {
        title: row.t,
        artist: artist.n,
        artistId: artist.id,
        isrc: row.i,
        moods: fusedLevels(soundReading(sound), words, trust),
        energy: sound.energy,
        confidence: moodConfidence(trust, lyrics === 'none'),
        read: words !== null,
        // Whatever language the page is in: the words are as sad when the person does not follow them.
        sadWords:
          words !== null &&
          row.c >= SAD_WORDS.confidence &&
          SAD_WORDS.faces.some(face => (words[face] as number) >= SAD_WORDS.level),
        families: row.f.filter(isFamilyId),
        styles: row.s,
        decade: decadeOf(row.y),
        lyrics,
        origin: 'atlas' as const,
      },
    ];
  });

/**
 * A song found while the playlist is made: nobody read its words, so its mood comes from its sound alone, and the
 * language of its words is guessed from the artist's country.
 *
 * @param recording The recording.
 * @param sound Its sound.
 * @param families The families it was found in; none for a song found through an artist.
 * @param styles The genres it was found in.
 * @returns The song.
 */
export const liveSong = (
  recording: OpenRecording,
  sound: SoundFeatures,
  families: readonly FamilyId[],
  styles: readonly string[],
): AtlasSong => ({
  title: recording.title,
  artist: recording.artist,
  artistId: recording.artistMbid,
  isrc: recording.isrcs[0] ?? '',
  moods: fusedLevels(soundReading(sound), null, 0),
  energy: sound.energy,
  confidence: moodConfidence(0, false),
  read: false,
  sadWords: false,
  families,
  styles,
  decade: decadeOf(recording.year),
  lyrics: AREA_LANGUAGES[recording.area] ?? null,
  origin: 'live',
});

/**
 * The key a song is remembered by, for a like or a change.
 *
 * @param song The song.
 * @returns Its title and artist, which together name one song.
 */
export const songKey = (song: Pick<AtlasSong, 'title' | 'artist'>): string => `${song.title} — ${song.artist}`;

/**
 * A name reduced to its letters and digits, without accents or case, to compare names written in different ways:
 * "Sigur Rós" and "sigur ros" are the same artist.
 *
 * @param name A name.
 * @returns The comparable form.
 */
export const comparableName = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
