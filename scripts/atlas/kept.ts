/**
 * The songs of the atlas the page uses now, as the phases of the script read songs. A new build starts from them, so it
 * never loses one, and never asks again for its sound or its reading: the cache that found them may be gone.
 */
import { LANGUAGE_LETTERS, MOODS } from '@constants';
import { comparableTitle, isFamilyId, soundOfLetters } from '@helpers';

import type { AtlasFiles, KeptSongs, LyricsState, Rating, SeedArtist } from './atlas-build.model';

/**
 * The songs of an atlas, each under an id made of its artist and its title, which stays the same in the next atlas.
 *
 * @param atlas The atlas, as the page downloads it.
 * @returns Its songs, with what the phases of a build know of each, and their artists.
 */
export const keptSongs = ({ index, pieces }: AtlasFiles): KeptSongs => {
  const songs = pieces.flatMap(({ artists, songs: own }) =>
    own.t.map((title, place) => {
      const at = own.a[place] as number;
      const artist = artists.a[at] as number;
      const genres = index.genres[index.artists.g[artist] as number];
      const id = artists.id[at] as string;
      const name = index.artists.n[artist] as string;
      const levels = own.m.slice(place * MOODS.length, (place + 1) * MOODS.length);
      return {
        mbid: `kept:${id}:${comparableTitle(title)}`,
        title,
        name,
        credit: own.w[place] || name,
        artistMbid: id,
        families: (genres?.f ?? []).filter(isFamilyId),
        styles: genres?.s ?? [],
        year: own.y[place] || null,
        isrc: own.i[place] as string,
        language: LANGUAGE_LETTERS[own.l.charAt(place)] ?? '',
        sound: soundOfLetters(own.snd.slice(place * 7, place * 7 + 7)),
        rating: { v: levels.startsWith('-') ? '' : levels, c: Number(own.c.charAt(place)) },
      };
    }),
  );
  const byId = <T>(valueOf: (song: (typeof songs)[number]) => T): Record<string, T> =>
    Object.fromEntries(songs.map(song => [song.mbid, valueOf(song)]));
  return {
    artists: Object.fromEntries(
      songs.map(({ artistMbid, name, families, styles, language }): [string, SeedArtist] => [
        artistMbid,
        { mbid: artistMbid, name, italian: language === 'it', families, styles, listens: 0, rare: false },
      ]),
    ),
    candidates: songs.map(({ mbid, families, styles, language }) => ({
      mbid,
      listens: 0,
      listeners: 0,
      famous: false,
      families,
      styles,
      italian: language === 'it',
    })),
    metadata: byId(({ mbid, title, credit, artistMbid, year, isrc }) => ({
      mbid,
      title,
      artist: credit,
      artistMbid,
      area: '',
      year,
      lengthMs: null,
      isrcs: isrc === '' ? [] : [isrc],
    })),
    sound: byId(({ sound }) => sound),
    lyrics: byId(({ language }): LyricsState => (language === 'none' ? 'instrumental' : 'missing')),
    ratings: byId(({ rating, language }): Rating => ({ ...rating, l: language })),
  };
};
