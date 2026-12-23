import { CLOSENESS, MAP_LETTERS } from '@constants';
import type { AtlasIndexFile, AtlasMapFile } from '@models';

import { languagesOfPieces, weightsOfArtists } from './atlas-share.helper';

/** The numbers of every artist of the map, each artist a row of length 1. */
const rowsOf = (map: AtlasMapFile): Float32Array => {
  const middle = (MAP_LETTERS.length - 1) / 2;
  const rows = Float32Array.from(map.v, letter => MAP_LETTERS.indexOf(letter) - middle);
  for (let start = 0; start < rows.length; start += map.d) {
    const row = rows.subarray(start, start + map.d);
    const length = Math.hypot(...row);
    row.forEach((value, column) => (row[column] = value / length));
  }
  return rows;
};

/** How much each artist goes with those told: the more, the nearer it is on the map to those that count most. */
const likenessOf = (map: AtlasMapFile, told: ReadonlyMap<number, number>): Float32Array => {
  const rows = rowsOf(map);
  const sums = new Float32Array(rows.length / map.d);
  for (const [place, weight] of told) {
    const own = rows.subarray(place * map.d, (place + 1) * map.d);
    for (let other = 0; other < sums.length; other += 1) {
      let likeness = 0;
      for (let column = 0; column < map.d; column += 1) {
        likeness += (own[column] as number) * (rows[other * map.d + column] as number);
      }
      // An artist on the other side of the map says nothing against one, and a near one says much more than a far one.
      sums[other] = (sums[other] as number) + weight * Math.max(0, likeness) ** 2;
    }
  }
  return sums;
};

/**
 * How close every artist of the atlas is to those a person plays or typed, by who is listened to by the same people.
 *
 * Each language gets its share: for a person who plays as many Italian artists as English ones, so are the closest. The
 * Italian ones are all near each other on the map, as the same people play them, and without this they came before any
 * other: people who play 42% of Italian music on average got 76% of it.
 *
 * @param index The index of the atlas.
 * @param map The map of its artists.
 * @param told How much each artist they play or typed counts, by its place in the index.
 * @returns The closeness of each artist, by its place in the index, from 1, the closest, to 0: see {@link CLOSENESS}.
 */
export const closenessOf = (
  index: AtlasIndexFile,
  map: AtlasMapFile,
  told: ReadonlyMap<number, number>,
): readonly number[] => {
  const languages = languagesOfPieces(index);
  const weights = weightsOfArtists(index);
  const pieceOf = (artist: number): number => index.artists.p[artist] as number;
  const languageOf = (artist: number): string => languages[pieceOf(artist)] as string;
  const all = [...told.values()].reduce((sum, weight) => sum + weight, 0);
  const shares = new Map<string, number>();
  told.forEach((weight, artist) =>
    shares.set(languageOf(artist), (shares.get(languageOf(artist)) ?? 0) + weight / all),
  );
  const likeness = likenessOf(map, told);
  const closeness = Array.from(likeness, () => 0);
  const last = Math.log(1 + (likeness.length - 1) / CLOSENESS.near);
  // The artists of its language before each one, and how far from the first that is when the language has its share. One
  // across the map from all of theirs, or of a language they do not play, stays at 0.
  const before = new Map<string, number>();
  [...likeness.keys()]
    .filter(artist => (likeness[artist] as number) > 0 && shares.has(languageOf(artist)))
    .sort((a, b) => (likeness[b] as number) - (likeness[a] as number))
    .forEach(artist => {
      const language = languageOf(artist);
      const rank = before.get(language) ?? 0;
      before.set(language, rank + (weights[pieceOf(artist)] as number));
      const place = rank / (shares.get(language) as number);
      closeness[artist] = Math.max(0, 1 - Math.log(1 + place / CLOSENESS.near) / last);
    });
  return closeness;
};

/**
 * What the artists a person plays and those they typed count, together: each one typed as much as all those they play.
 *
 * @param played How much they play each artist, by comparable name.
 * @param typed The artists typed, as comparable names.
 * @param placesOf The places in the index of the artists with a name.
 * @returns What each artist of the atlas counts, by its place in the index; empty when the atlas has none of them.
 */
export const toldArtists = (
  played: ReadonlyMap<string, number>,
  typed: readonly string[],
  placesOf: (name: string) => readonly number[],
): ReadonlyMap<number, number> => {
  // Of the artists with one name, the most listened one is meant.
  const placed = (names: Iterable<readonly [string, number]>): [number, number][] =>
    [...names].flatMap(([name, weight]) =>
      placesOf(name)
        .slice(0, 1)
        .map((place): [number, number] => [place, weight]),
    );
  const most = placed(played)
    .sort(([, a], [, b]) => b - a)
    .slice(0, CLOSENESS.told);
  const total = most.reduce((sum, [, weight]) => sum + weight, 0);
  const told = new Map(most.map(([place, weight]) => [place, weight / total]));
  placed(typed.map(name => [name, 1])).forEach(([place, weight]) => told.set(place, (told.get(place) ?? 0) + weight));
  return told;
};
