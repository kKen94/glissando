/**
 * How the script that builds the atlas cuts it in pieces, so a playlist downloads only those it may need: the artists
 * who sing in one language with the same families of genres go together, the most listened first.
 */
import { ATLAS_PLAN, LANGUAGE_LETTERS, MOODS, SOUND_LETTERS } from '@constants';
import { decadeOf } from '@helpers';
import type { AtlasFileGenres, AtlasPieceFile, SoundFeatures } from '@models';

import type { ArtistGroup, AtlasArtist, AtlasFiles, AtlasRow } from './atlas-build.model';

const CREDITS =
  'Songs and artists: MusicBrainz and ListenBrainz (CC0; genre tags CC BY-NC-SA 3.0). Sound: ReccoBeats. ' +
  'Moods: what listeners feel with each song, estimated by a language model.';

/** The letter of a language in the atlas, and `-` for one a person cannot pick. */
const letterOf = (language: string): string =>
  Object.entries(LANGUAGE_LETTERS).find(([, known]) => known === language)?.[0] ?? '-';

/** The seven letters of a sound, as `AtlasFileSongs` says. */
const lettersOf = (sound: SoundFeatures): string =>
  [sound.valence, sound.energy, sound.danceability, sound.acousticness, sound.instrumentalness, sound.speechiness]
    .map(share => SOUND_LETTERS.charAt(Math.round(Math.min(1, Math.max(0, share)) * (SOUND_LETTERS.length - 1))))
    .join('') + String(sound.mode);

/** How many times each value is there. */
const countsOf = (values: readonly string[]): Map<string, number> => {
  const counts = new Map<string, number>();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return counts;
};

/** The language most of an artist's songs are in. */
const languageOf = (artist: AtlasArtist): string =>
  [...countsOf(artist.songs.map(song => letterOf(song.language)))].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '-';

/** Two groups as one. */
const joined = (a: ArtistGroup, b: ArtistGroup): ArtistGroup => {
  const families = new Map(a.families);
  b.families.forEach((songs, family) => families.set(family, (families.get(family) ?? 0) + songs));
  return { language: a.language, artists: [...a.artists, ...b.artists], songs: a.songs + b.songs, families };
};

/** The songs downloaded in vain when a group is asked for one of its families: those of the others. */
const wasteOf = (group: ArtistGroup): number =>
  [...group.families.values()].reduce((sum, songs) => sum + group.songs - songs, 0);

/** The artists in groups: by language and set of families, the small groups joined to the one that wastes least. */
const groupsOf = (artists: readonly AtlasArtist[]): ArtistGroup[] => {
  const bySet = new Map<string, ArtistGroup>();
  for (const artist of artists) {
    const language = languageOf(artist);
    const key = [language, ...[...artist.families].sort()].join('|');
    const own: ArtistGroup = {
      language,
      artists: [artist],
      songs: artist.songs.length,
      families: new Map(artist.families.map(family => [family, artist.songs.length])),
    };
    const known = bySet.get(key);
    bySet.set(key, known === undefined ? own : joined(known, own));
  }
  let groups = [...bySet.values()];
  for (;;) {
    const [small] = groups
      .filter(
        group =>
          group.songs < ATLAS_PLAN.pieces.least &&
          groups.some(other => other !== group && other.language === group.language),
      )
      .sort((a, b) => a.songs - b.songs);
    if (small === undefined) {
      return groups;
    }
    const [best] = groups
      .filter(other => other !== small && other.language === small.language)
      .map(other => ({ other, waste: wasteOf(joined(other, small)) - wasteOf(other) }))
      .sort((a, b) => a.waste - b.waste);
    const near = (best as { other: ArtistGroup }).other;
    groups = [...groups.filter(group => group !== small && group !== near), joined(near, small)];
  }
};

/** A group cut in pieces of about as many songs, the most listened artists in the first. */
const cut = (group: ArtistGroup): AtlasArtist[][] => {
  const count = Math.max(1, Math.round(group.songs / ATLAS_PLAN.pieces.most));
  const pieces: AtlasArtist[][] = [[]];
  let songs = 0;
  for (const artist of [...group.artists].sort((a, b) => b.listens - a.listens)) {
    if (songs >= (group.songs / count) * pieces.length) {
      pieces.push([]);
    }
    pieces.at(-1)?.push(artist);
    songs += artist.songs.length;
  }
  return pieces;
};

/**
 * The tenth each song is in among those of its language, by how many people listen to it: from 0, the fewest, to 9; one
 * with an article on Wikipedia is in {@link ATLAS_PLAN.known.tenth} at least.
 */
const tenthsOf = (songs: readonly AtlasRow[]): ReadonlyMap<AtlasRow, number> => {
  const all = countsOf(songs.map(song => letterOf(song.language)));
  const before = new Map<string, number>();
  return new Map(
    [...songs]
      .sort((a, b) => a.listeners - b.listeners)
      .map(song => {
        const language = letterOf(song.language);
        const place = before.get(language) ?? 0;
        before.set(language, place + 1);
        const tenth = Math.floor((10 * place) / (all.get(language) as number));
        return [song, song.famous ? Math.max(ATLAS_PLAN.known.tenth, tenth) : tenth];
      }),
  );
};

/** A piece as the page downloads it. */
const pieceOf = (
  artists: readonly AtlasArtist[],
  places: ReadonlyMap<string, number>,
  tenths: ReadonlyMap<AtlasRow, number>,
): AtlasPieceFile => {
  const songs = artists.flatMap((artist, own) => artist.songs.map(song => ({ song, own, artist })));
  const column = <T>(valueOf: (row: { song: AtlasRow; own: number; artist: AtlasArtist }) => T): T[] =>
    songs.map(valueOf);
  return {
    artists: {
      a: artists.map(({ id }) => places.get(id) as number),
      id: artists.map(({ id }) => id),
      near: artists.map(({ id, near }) =>
        [...new Set(near)]
          .filter(other => other !== id)
          .flatMap(other => places.get(other) ?? [])
          .slice(0, ATLAS_PLAN.pieces.near),
      ),
    },
    songs: {
      t: column(({ song }) => song.title),
      a: column(({ own }) => own),
      w: column(({ song, artist }) => (song.credit === artist.name ? '' : song.credit)),
      y: column(({ song }) => song.year ?? 0),
      l: column(({ song }) => letterOf(song.language)).join(''),
      snd: column(({ song }) => lettersOf(song.sound)).join(''),
      m: column(({ song }) => (song.levels.length === MOODS.length ? song.levels : '-'.repeat(MOODS.length))).join(''),
      c: column(({ song }) => String(song.known)).join(''),
      h: column(({ song }) => String(tenths.get(song))).join(''),
      i: column(({ song }) => song.isrc),
    },
  };
};

/**
 * Cuts the atlas in pieces.
 *
 * @param all The artists with their songs; one with none is left out.
 * @param built The day, as YYYY-MM-DD.
 * @returns The index, with its version still empty: the caller names it by the content of the files; and the pieces.
 */
export const cutAtlas = (all: readonly AtlasArtist[], built: string): AtlasFiles => {
  const artists = all.filter(artist => artist.songs.length > 0).sort((a, b) => b.listens - a.listens);
  const places = new Map(artists.map(({ id }, place) => [id, place]));
  const pieces = groupsOf(artists).flatMap(group => cut(group).map((own, tier) => ({ own, best: tier === 0 })));
  const tenths = tenthsOf(artists.flatMap(artist => artist.songs));
  const pieceOfArtist = new Map(pieces.flatMap(({ own }, place) => own.map(({ id }) => [id, place] as const)));
  const genres = new Map<string, { place: number; genres: AtlasFileGenres }>();
  const genresOf = ({ families: f, styles: s }: AtlasArtist): number => {
    const key = JSON.stringify([f, s]);
    const known = genres.get(key) ?? { place: genres.size, genres: { f, s } };
    genres.set(key, known);
    return known.place;
  };
  return {
    index: {
      version: '',
      built,
      credits: CREDITS,
      artists: {
        n: artists.map(({ name }) => name),
        g: artists.map(genresOf),
        p: artists.map(({ id }) => pieceOfArtist.get(id) as number),
      },
      genres: [...genres.values()].map(known => known.genres),
      pieces: pieces.map(({ own, best }) => {
        const songs = own.flatMap(artist => artist.songs);
        const counted = (values: readonly string[]): Record<string, number> => Object.fromEntries(countsOf(values));
        return {
          n: songs.length,
          f: counted(own.flatMap(artist => artist.songs.flatMap(() => artist.families))),
          s: counted(own.flatMap(artist => artist.songs.flatMap(() => artist.styles))),
          d: counted(
            songs.map(song => decadeOf(song.year)).flatMap(decade => (decade === null ? [] : [String(decade)])),
          ),
          l: counted(songs.flatMap(song => LANGUAGE_LETTERS[letterOf(song.language)] ?? [])),
          best,
        };
      }),
    },
    pieces: pieces.map(({ own }) => pieceOf(own, places, tenths)),
  };
};
