import { AREA_LANGUAGES, HEARD_UNKNOWN } from '@constants';
import type { AtlasSong, Decade, FamilyId, OpenRecording, SoundFeatures } from '@models';

import { isDecade } from './details.helper';
import { moodConfidence, soundLevels } from './song-mood.helper';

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
  heard: HEARD_UNKNOWN,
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

/**
 * A title or a name with the characters people type: MusicBrainz writes "L’anno che verrà" and "a‐ha" with a curly
 * apostrophe and a hyphen of its own, and a search that looks for the very same characters finds neither.
 *
 * @param text A title or a name.
 * @returns It with straight quotes, plain hyphens, three dots and plain spaces.
 */
export const plainText = (text: string): string =>
  text
    .replace(/[\u2018-\u201b\u02bc\u2032]/g, "'")
    .replace(/[\u201c-\u201f\u2033]/g, '"')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\u00a0\u202f]/g, ' ');
