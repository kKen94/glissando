import {
  ATLAS_LOAD,
  CLOSENESS,
  FELT_PER_LEVEL,
  LANGUAGE_LETTERS,
  MOODS,
  SOUND_LETTERS,
  STYLE_KEY_PREFIX,
} from '@constants';
import type {
  AtlasFileGenres,
  AtlasFilePiece,
  AtlasIndexFile,
  AtlasPieceFile,
  AtlasSong,
  AtlasWanted,
  GenreChoice,
  SoundFeatures,
} from '@models';

import { languagesOfPieces, weightsOfArtists } from './atlas-share.helper';
import { comparableName, decadeOf } from './atlas.helper';
import { isFamilyId } from './genres.helper';
import { luckOf } from './mood-path.helper';
import { isSadSong, moodConfidence, songLevels } from './song-mood.helper';

/**
 * The places of the artists with a name in the index of the atlas, the most listened first.
 *
 * @param index The index.
 * @returns The places of each comparable name.
 */
export const placesOfNames = (index: AtlasIndexFile): ReadonlyMap<string, readonly number[]> => {
  const places = new Map<string, number[]>();
  index.artists.n.forEach((name, place) => {
    const known = places.get(comparableName(name));
    if (known === undefined) {
      places.set(comparableName(name), [place]);
    } else {
      known.push(place);
    }
  });
  return places;
};

/** The share of the songs of a piece with one of the values picked, from how many have each; all of them with none picked. */
const shareOf = (piece: AtlasFilePiece, counts: Readonly<Record<string, number>>, picked: readonly string[]): number =>
  picked.length === 0 ? 1 : Math.min(1, picked.reduce((sum, value) => sum + (counts[value] ?? 0), 0) / piece.n);

/** The share of the songs of a piece in the genres picked: those of a family picked whole, or of its exact genres. */
const genreShare = (piece: AtlasFilePiece, genres: GenreChoice): number => {
  const shares = Object.entries(genres).map(([family, choice]) =>
    choice === 'all'
      ? shareOf(piece, piece.f, [family])
      : shareOf(
          piece,
          piece.s,
          choice.map(style => style.slice(STYLE_KEY_PREFIX.length)),
        ),
  );
  return shares.length === 0
    ? 1
    : Math.min(
        1,
        shares.reduce((sum, share) => sum + share, 0),
      );
};

/**
 * How many artists close to the person's each piece has: the closest one counts as one, one just close enough, see
 * {@link CLOSENESS.piece}, as nothing, and one with more songs than the usual more.
 */
const closeIn = (index: AtlasIndexFile, closeness: readonly number[]): readonly number[] => {
  const weights = weightsOfArtists(index);
  const close = index.pieces.map(() => 0);
  closeness.forEach((value, artist) => {
    const piece = index.artists.p[artist] as number;
    const count = Math.max(0, value - CLOSENESS.piece) / (1 - CLOSENESS.piece);
    close[piece] = (close[piece] as number) + count * (weights[piece] as number);
  });
  return close;
};

/**
 * Some pieces, in the order drawn, moved so that wherever a playlist stops taking them it has the same part of the close
 * artists of each language. The Italian ones are in a few pieces and the English ones in many: by the draw alone, the
 * Italian pieces came first. A piece goes where half of its own artists are in, so the only piece with the few artists of
 * a language somebody hardly plays does not come before all the others.
 */
const byLanguage = (index: AtlasIndexFile, drawn: readonly number[], close: readonly number[]): number[] => {
  const languages = languagesOfPieces(index);
  const closeOf = (piece: number): number => close[piece] as number;
  const all = new Map<string, number>();
  const before = drawn.map(piece => {
    const language = languages[piece] as string;
    const sum = all.get(language) ?? 0;
    all.set(language, sum + closeOf(piece));
    return sum;
  });
  return drawn
    .map((piece, place) => {
      const total = all.get(languages[piece] as string) as number;
      return { piece, part: total === 0 ? 1 : ((before[place] as number) + closeOf(piece) / 2) / total };
    })
    .sort((a, b) => a.part - b.part)
    .map(({ piece }) => piece);
};

/**
 * The pieces of an atlas in the order a playlist wants them. The seed draws them: one where twice the share of the songs
 * suits has four times the chances, and so has one with twice the artists close to the person's, see {@link byLanguage}.
 * When they said none, those with the best known artists come by turns with the others.
 */
const drawnFor = (
  index: AtlasIndexFile,
  seed: number,
  fitOf: (piece: AtlasFilePiece) => number,
  close: readonly number[],
): number[] => {
  const drawn = [...index.pieces.entries()]
    .map(([place, piece]) => ({
      place,
      best: piece.best,
      chances: (fitOf(piece) * (1 + (close[place] as number))) ** 2,
    }))
    .filter(({ chances }) => chances > 0)
    .map(({ place, best, chances }) => ({ place, best, luck: Math.log(luckOf(seed, String(place))) / chances }))
    .sort((a, b) => b.luck - a.luck);
  const placesOf = (pieces: typeof drawn): number[] => pieces.map(({ place }) => place);
  if (close.some(count => count > 0)) {
    return byLanguage(index, placesOf(drawn), close);
  }
  const best = placesOf(drawn.filter(piece => piece.best));
  const others = placesOf(drawn.filter(piece => !piece.best));
  return Array.from({ length: Math.max(best.length, others.length) }, (_, turn) => [
    ...best.slice(turn, turn + 1),
    ...others.slice(turn, turn + 1),
  ]).flat();
};

/**
 * The pieces of the atlas a playlist downloads: those of the artists typed, and one for each family picked; then those
 * with many songs in the genres, the decades and the languages picked, as {@link drawnFor} orders them, until there are
 * {@link ATLAS_LOAD.songs} songs. When they have too few songs that suit, those with some of them come too; and, since a
 * playlist never takes a song in another language, those with the most songs in the languages picked.
 *
 * @param index The index of the atlas.
 * @param names The places of its artists, from {@link placesOfNames}.
 * @param wanted What the playlist wants.
 * @param closeness How close each artist is to the person's, by its place in the index; empty when they said none.
 * @returns The pieces, by their places in the index.
 */
export const piecesFor = (
  index: AtlasIndexFile,
  names: ReadonlyMap<string, readonly number[]>,
  wanted: AtlasWanted,
  closeness: readonly number[],
): number[] => {
  // Every place below is one of a piece of the index.
  const pieceAt = (place: number): AtlasFilePiece => index.pieces[place] as AtlasFilePiece;
  const piecesOf = (name: string): number[] => (names.get(name) ?? []).map(artist => index.artists.p[artist] as number);
  const close = closeIn(index, closeness);
  const inLanguage = (piece: AtlasFilePiece): number => piece.n * shareOf(piece, piece.l, wanted.lyrics);
  /** The share of a piece that suits, as if its genres, decades and languages said nothing of each other. */
  const fitOf = (piece: AtlasFilePiece, genres = wanted.genres): number =>
    genreShare(piece, genres) *
    shareOf(piece, piece.d, wanted.decades.map(String)) *
    shareOf(piece, piece.l, wanted.lyrics);

  const taken = new Set(wanted.artists.flatMap(name => piecesOf(comparableName(name))));
  const sum = (of: (piece: AtlasFilePiece) => number): number =>
    [...taken].reduce((all, place) => all + of(pieceAt(place)), 0);
  const isFull = (): boolean => sum(piece => piece.n) >= ATLAS_LOAD.songs;
  const take = (places: readonly number[], isEnough: () => boolean): void => {
    for (const place of places) {
      if (isEnough()) {
        return;
      }
      taken.add(place);
    }
  };
  for (const [family, choice] of Object.entries(wanted.genres)) {
    drawnFor(index, wanted.seed, piece => fitOf(piece, { [family]: choice }), close)
      .slice(0, 1)
      .forEach(place => taken.add(place));
  }
  const drawn = drawnFor(index, wanted.seed, fitOf, close);
  take(
    drawn.filter(place => fitOf(pieceAt(place)) >= ATLAS_LOAD.share),
    isFull,
  );
  take(drawn, () => isFull() || sum(piece => piece.n * fitOf(piece)) >= ATLAS_LOAD.least);
  take(
    [...index.pieces.keys()]
      .filter(place => inLanguage(pieceAt(place)) > 0)
      .sort((a, b) => inLanguage(pieceAt(b)) - inLanguage(pieceAt(a))),
    () => sum(inLanguage) >= ATLAS_LOAD.least,
  );
  return [...taken];
};

/**
 * The sound of a song as a piece of the atlas keeps it.
 *
 * @param letters Its seven letters, see `AtlasFileSongs`.
 * @returns The features.
 */
export const soundOfLetters = (letters: string): SoundFeatures => {
  const share = (feature: number): number =>
    Math.max(0, SOUND_LETTERS.indexOf(letters.charAt(feature))) / (SOUND_LETTERS.length - 1);
  return {
    valence: share(0),
    energy: share(1),
    danceability: share(2),
    acousticness: share(3),
    instrumentalness: share(4),
    speechiness: share(5),
    mode: Number(letters.charAt(6)),
  };
};

/**
 * The songs of a piece of the atlas, with the mood of each from what listeners feel with it and from its sound.
 *
 * @param index The index of the atlas.
 * @param piece The piece.
 * @returns The songs.
 */
export const songsOfPiece = (index: AtlasIndexFile, piece: AtlasPieceFile): AtlasSong[] => {
  const { songs } = piece;
  const artists = piece.artists.a.map((place, own) => {
    const genres = index.genres[index.artists.g[place] as number] as AtlasFileGenres;
    return {
      name: index.artists.n[place] as string,
      id: piece.artists.id[own] as string,
      families: genres.f.filter(isFamilyId),
      styles: genres.s,
    };
  });
  return songs.t.map((title, place) => {
    const artist = artists[songs.a[place] as number] as (typeof artists)[number];
    const sound = soundOfLetters(songs.snd.slice(place * 7, place * 7 + 7));
    const digits = songs.m.slice(place * MOODS.length, (place + 1) * MOODS.length);
    const felt = digits.startsWith('-') ? null : [...digits].map(digit => Number(digit) / FELT_PER_LEVEL);
    return {
      title,
      artist: songs.w[place] || artist.name,
      artistId: artist.id,
      isrc: songs.i[place] as string,
      moods: songLevels(sound, felt),
      energy: sound.energy,
      confidence: moodConfidence(felt === null ? null : Number(songs.c.charAt(place))),
      heard: Number(songs.h.charAt(place)) / 9,
      read: felt !== null,
      sad: felt !== null && isSadSong(felt),
      families: artist.families,
      styles: artist.styles,
      decade: decadeOf(songs.y[place] || null),
      lyrics: LANGUAGE_LETTERS[songs.l.charAt(place)] ?? null,
      origin: 'atlas' as const,
    };
  });
};
