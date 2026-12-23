import { HEARD_UNKNOWN, MOODS, OPEN_SOURCES, TOP_LEVEL } from '@constants';
import type { AtlasSong, OpenSource, PathStop, RecentList } from '@models';

import { isDecade, isLyrics } from './details.helper';
import { isFamilyId } from './genres.helper';
import { isList } from './list.helper';
import { isRecord, stringsOf } from './storage.helper';

/** A number from 0 to 1, as the energy and the confidence of a song are. */
const isShare = (value: unknown): value is number => typeof value === 'number' && value >= 0 && value <= 1;

/** A stop of a path: a whole number from 0. */
const isStopIndex = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

/**
 * A song of a playlist, read back from storage: the page keeps whole songs, since a song found while the playlist was
 * made is in no atlas.
 *
 * @param value A stored value.
 * @returns The song, or undefined when the value is not one.
 */
export const storedSong = (value: unknown): AtlasSong | undefined => {
  if (!isRecord(value)) {
    return undefined;
  }
  const { title, artist, artistId, isrc, moods, energy, confidence, heard, read, sad, decade, lyrics, origin } = value;
  const levels =
    isList(moods) &&
    moods.length === MOODS.length &&
    moods.every(level => typeof level === 'number' && level >= 0 && level <= TOP_LEVEL)
      ? moods.map(Number)
      : undefined;
  if (
    typeof title !== 'string' ||
    typeof artist !== 'string' ||
    levels === undefined ||
    !isShare(energy) ||
    !isShare(confidence)
  ) {
    return undefined;
  }
  return {
    title,
    artist,
    artistId: typeof artistId === 'string' ? artistId : '',
    isrc: typeof isrc === 'string' ? isrc : '',
    moods: levels,
    energy,
    confidence,
    heard: isShare(heard) ? heard : HEARD_UNKNOWN,
    read: read === true,
    sad: sad === true,
    families: stringsOf(value['families']).filter(isFamilyId),
    styles: stringsOf(value['styles']),
    decade: isDecade(decade) ? decade : null,
    lyrics: isLyrics(lyrics) ? lyrics : null,
    origin: origin === 'live' ? 'live' : 'atlas',
  };
};

/**
 * The songs of a playlist, read back from storage.
 *
 * @param value A stored value.
 * @returns The songs, in order; a value that is not a song is left out. A song with no stop kept takes the stop of
 *   its place.
 */
export const storedStops = (value: unknown): PathStop[] =>
  (isList(value) ? value : [])
    .flatMap(stop => {
      if (!isRecord(stop)) {
        return [];
      }
      const song = storedSong(stop['song']);
      return song === undefined ? [] : [{ song, approximate: stop['approximate'] === true, kept: stop['stop'] }];
    })
    .map(({ song, approximate, kept }, place) => ({ song, approximate, stop: isStopIndex(kept) ? kept : place }));

/**
 * The open services that did not answer for a playlist, read back from storage.
 *
 * @param value A stored value.
 * @returns The services; a value that names none is left out.
 */
export const storedSources = (value: unknown): OpenSource[] =>
  (isList(value) ? value : []).filter((source): source is OpenSource => OPEN_SOURCES.some(known => known === source));

/**
 * The songs of the last playlists, read back from storage.
 *
 * @param value A stored value.
 * @returns The lists, in order; one with no time or no songs is left out.
 */
export const storedLists = (value: unknown): RecentList[] =>
  (isList(value) ? value : []).flatMap(list => {
    if (!isRecord(list) || typeof list['made'] !== 'number') {
      return [];
    }
    const songs = stringsOf(list['songs']);
    return songs.length === 0 ? [] : [{ made: list['made'], songs, listening: list['listening'] === true }];
  });
