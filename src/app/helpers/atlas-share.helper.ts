import type { AtlasIndexFile } from '@models';

/**
 * The language of each piece of the atlas: the one most of its songs are in, as a piece has artists of one language.
 *
 * @param index The index.
 * @returns The languages, in the order of the pieces.
 */
export const languagesOfPieces = (index: AtlasIndexFile): readonly string[] =>
  index.pieces.map(({ l }) =>
    Object.entries(l).reduce((most, [language, songs]) => (songs > (l[most] ?? 0) ? language : most), ''),
  );

/**
 * How many songs an artist of each piece has, next to the usual artist of the atlas: the Italian ones have more, and
 * without this a playlist would have more of them than the person plays.
 *
 * @param index The index.
 * @returns The weight of an artist of each piece: 1 for the usual one, 2 for one with twice the songs.
 */
export const weightsOfArtists = (index: AtlasIndexFile): readonly number[] => {
  const artists = index.pieces.map(() => 0);
  index.artists.p.forEach(piece => (artists[piece] = (artists[piece] as number) + 1));
  const usual = index.pieces.reduce((sum, { n }) => sum + n, 0) / index.artists.p.length;
  return index.pieces.map(({ n }, piece) => n / (artists[piece] as number) / usual);
};
