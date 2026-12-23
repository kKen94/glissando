/**
 * What the script gives the readers, who know much music, and what it does with one of their answers: the songs whose
 * moods nobody has told yet, and the Italian artists, whose genres few people tell on MusicBrainz.
 */
import { createHash } from 'node:crypto';

import { ATLAS_PLAN } from '@constants';
import type { SoundFeatures } from '@models';

import type { ArtistReading, Chosen, LinesToRead, Rating, SeedArtist } from './atlas-build.model';

/** A number from 0 to 1 that a text always gives, spread evenly. */
const spreadOf = (text: string): number => createHash('sha256').update(text).digest().readUInt32BE() / 2 ** 32;

/** A text on one line, without the bar that divides the fields. */
const field = (text: string): string => text.replace(/\s*[|\n\r]+\s*/g, ' / ').trim();

/** A genre's key as words, such as `classicRock`. */
const wordsOf = (key: string): string =>
  key
    .replace(/([A-Z0-9]+)/g, ' $1')
    .toLowerCase()
    .trim();

/**
 * The songs no reader has rated yet, for the readers: a line each, with a short key, the title, the artist, the genres
 * and the sound, never the words. The songs of an artist are far apart, or a reader gives them all the same levels.
 *
 * @param chosen The chosen songs.
 * @param sound Their sound, null when none was found.
 * @param ratings What the readers said, by id.
 * @returns The lines, and the song of each key.
 */
export const songsToRead = (
  chosen: readonly Chosen[],
  sound: Readonly<Record<string, SoundFeatures | null>>,
  ratings: Readonly<Record<string, Rating>>,
): LinesToRead => {
  const songs = chosen
    .filter(({ mbid }) => (sound[mbid] ?? null) !== null && ratings[mbid] === undefined)
    .sort((a, b) => spreadOf(a.mbid) - spreadOf(b.mbid));
  const keyed = songs.map((song, place): [string, Chosen] => [`n${String(place + 1).padStart(5, '0')}`, song]);
  return {
    keys: Object.fromEntries(keyed.map(([key, { mbid }]) => [key, mbid])),
    lines: keyed.map(([key, { mbid, title, artist, styles, families }]) => {
      const { mode, ...features } = sound[mbid] as SoundFeatures;
      const { valence, energy, danceability, acousticness, instrumentalness, speechiness } = features;
      const hundredths = [valence, energy, danceability, acousticness, instrumentalness, speechiness].map(value =>
        Math.round(value * 100),
      );
      const genres = (styles.length > 0 ? styles : families).slice(0, 4).map(wordsOf);
      return [
        key,
        field(title),
        field(artist),
        genres.join(', ') || '?',
        `${hundredths.join(' ')} ${mode === 1 ? 'major' : 'minor'}`,
      ].join(' | ');
    }),
  };
};

/**
 * The Italian artists whose genres no reader has told yet, for a reader: a line each, with a short key, the name and up
 * to three of the songs people listen to most, which tell artists with one name apart.
 *
 * @param artists The artists of the atlas.
 * @param chosen Their songs.
 * @param told What the readers said of the artists, by id.
 * @returns The lines, and the artist of each key.
 */
export const artistsToRead = (
  artists: readonly SeedArtist[],
  chosen: readonly Chosen[],
  told: Readonly<Record<string, ArtistReading>>,
): LinesToRead => {
  const songs = new Map<string, Chosen[]>();
  chosen.forEach(song => songs.set(song.artistMbid, [...(songs.get(song.artistMbid) ?? []), song]));
  const titlesOf = (mbid: string): string[] =>
    [...(songs.get(mbid) ?? [])]
      .sort((a, b) => b.listens - a.listens)
      .slice(0, ATLAS_PLAN.readers.titles)
      .map(({ title }) => field(title));
  const keyed = artists
    .filter(({ mbid, italian }) => italian && told[mbid] === undefined)
    .sort((a, b) => spreadOf(a.mbid) - spreadOf(b.mbid))
    .map((artist, place): [string, SeedArtist] => [`a${String(place + 1).padStart(4, '0')}`, artist]);
  return {
    keys: Object.fromEntries(keyed.map(([key, { mbid }]) => [key, mbid])),
    lines: keyed.map(([key, { mbid, name }]) => [key, field(name), titlesOf(mbid).join('; ') || '?'].join(' | ')),
  };
};

/**
 * The artists with the genres a reader told, for those it knew: people pick a genre to hear the artists they expect. Who
 * makes music for a scene of hate, or mostly speaks, is left out.
 *
 * @param artists The artists, with the genres of their tags or of their neighbours.
 * @param told What the readers said of the artists, by id.
 * @returns The artists that stay.
 */
export const withReadings = (
  artists: readonly SeedArtist[],
  told: Readonly<Record<string, ArtistReading>>,
): SeedArtist[] =>
  artists.flatMap(artist => {
    const reading = told[artist.mbid];
    if (reading?.out === true) {
      return [];
    }
    return reading === undefined || reading.c === 0 || reading.families.length === 0
      ? [artist]
      : [{ ...artist, families: reading.families, styles: reading.styles }];
  });
