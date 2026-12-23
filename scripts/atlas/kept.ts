/**
 * The songs of the atlas the page uses now, as the phases of the script read songs. A new build starts from them, so it
 * never loses one, and never asks again for its sound or its reading: the cache that found them may be gone.
 */
import { comparableTitle, soundOfRow } from '@helpers';
import type { AtlasFile, FamilyId } from '@models';

import type { KeptSongs, LyricsState, Rating } from './atlas-build.model';

/**
 * The songs of an atlas, each under an id made of its artist and its title, which stays the same in the next atlas.
 *
 * @param atlas The atlas, as the page downloads it.
 * @returns Its songs, with what the phases of a build know of each; a row with no artist or no sound is left out, as the
 * page does.
 */
export const keptSongs = (atlas: AtlasFile): KeptSongs => {
  const songs = atlas.songs.flatMap(row => {
    const artist = atlas.artists[row.a];
    const sound = soundOfRow(row.snd);
    return artist === undefined || sound === null
      ? []
      : [{ row, artist, sound, mbid: `kept:${artist.id}:${comparableTitle(row.t)}` }];
  });
  const byId = <T>(valueOf: (song: (typeof songs)[number]) => T): Record<string, T> =>
    Object.fromEntries(songs.map(song => [song.mbid, valueOf(song)]));
  return {
    candidates: songs.map(({ row, mbid }) => ({
      mbid,
      popularity: 100,
      families: row.f as readonly FamilyId[],
      styles: row.s,
      italianRadio: row.l === 'it',
    })),
    metadata: byId(({ row, artist, mbid }) => ({
      mbid,
      title: row.t,
      artist: artist.n,
      artistMbid: artist.id,
      area: '',
      year: row.y,
      lengthMs: null,
      isrcs: row.i === '' ? [] : [row.i],
    })),
    sound: byId(({ sound }) => sound),
    lyrics: byId(({ row }): LyricsState => (row.l === 'none' ? 'instrumental' : 'missing')),
    ratings: byId(({ row }): Rating => ({ v: row.m, c: row.c, l: row.l })),
  };
};
