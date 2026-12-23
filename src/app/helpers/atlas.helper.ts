import { AREA_LANGUAGES, FELT_PER_LEVEL, MOODS, SOUND_FEATURES } from '@constants';
import type { AtlasFile, AtlasSong, Decade, FamilyId, OpenRecording, SoundFeatures } from '@models';

import { isDecade, isLyrics } from './details.helper';
import { isFamilyId } from './genres.helper';
import { isSadSong, moodConfidence, songLevels, soundLevels } from './song-mood.helper';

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
 * The songs of the atlas, with the mood of each from what listeners feel with it and from its sound.
 *
 * @param file The atlas.
 * @returns The songs; a row with no artist or no sound is left out.
 */
export const atlasSongs = (file: AtlasFile): AtlasSong[] =>
  file.songs.flatMap(row => {
    const artist = file.artists[row.a];
    const sound = soundOfRow(row.snd);
    if (artist === undefined || sound === null) {
      return [];
    }
    const felt = row.m.length === MOODS.length ? [...row.m].map(digit => Number(digit) / FELT_PER_LEVEL) : null;
    return [
      {
        title: row.t,
        artist: artist.n,
        artistId: artist.id,
        isrc: row.i,
        moods: songLevels(sound, felt),
        energy: sound.energy,
        confidence: moodConfidence(felt === null ? null : row.c),
        read: felt !== null,
        sad: felt !== null && isSadSong(felt),
        families: row.f.filter(isFamilyId),
        styles: row.s,
        decade: decadeOf(row.y),
        lyrics: isLyrics(row.l) ? row.l : null,
        origin: 'atlas' as const,
      },
    ];
  });

/**
 * A song found while the playlist is made: nobody estimated what listeners feel with it, so its mood comes from its
 * sound alone, and the language of its words is guessed from the artist's country.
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
  moods: soundLevels(sound),
  energy: sound.energy,
  confidence: moodConfidence(null),
  read: false,
  sad: false,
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
