/**
 * The map of the artists: who is played by the same people is near on it, so the page can tell which artists a person
 * would play from those they play already. It is made of what public listeners of ListenBrainz play, of the artists
 * ListenBrainz finds near each one, and of the genres and languages; nothing of a listener is left in it.
 */
import { ATLAS_PLAN, LANGUAGE_LETTERS, MAP_LETTERS } from '@constants';
import { luckOf } from '@helpers';
import type { AtlasMapFile } from '@models';

import type { AtlasFiles, MapRow } from './atlas-build.model';

/** A row with its length set: a person who plays three hundred artists says as much as one who plays fifty. */
const scaled = (row: MapRow, length: number): MapRow => {
  const now = Math.hypot(...row.map(([, weight]) => weight));
  return row.map(([artist, weight]) => [artist, (weight / now) * length]);
};

/** How many lists each artist is in. */
const countIn = (lists: readonly (readonly number[])[], artists: number): Float64Array => {
  const counts = new Float64Array(artists);
  lists.forEach(list => list.forEach(artist => (counts[artist] = (counts[artist] as number) + 1)));
  return counts;
};

/**
 * Lists of artists as rows: the first of a list count more than the last, by half after so many places, and an artist in
 * few lists more than one in all of them, who says little of a person.
 */
const rowsOfLists = (lists: readonly (readonly number[])[], artists: number, half: number): MapRow[] => {
  const counts = countIn(lists, artists);
  return lists.map(list =>
    list.map((artist, rank) => [
      artist,
      Math.log(1 + lists.length / (5 + (counts[artist] as number))) / Math.sqrt(1 + (3 * rank) / half),
    ]),
  );
};

/** The artists of each genre, of each family and of each language but English, which most sing in. */
const groupsOf = ({ index, pieces }: AtlasFiles): number[][] => {
  const groups = new Map<string, number[]>();
  const add = (name: string, artist: number): void => {
    groups.set(name, [...(groups.get(name) ?? []), artist]);
  };
  index.artists.g.forEach((place, artist) => {
    const genres = index.genres[place];
    genres?.f.forEach(family => add(`family ${family}`, artist));
    genres?.s.forEach(style => add(`style ${style}`, artist));
  });
  for (const { artists, songs } of pieces) {
    artists.a.forEach((artist, own) => {
      const letters = songs.a.flatMap((by, song) => (by === own ? [songs.l.charAt(song)] : []));
      Object.entries(LANGUAGE_LETTERS)
        .filter(
          ([letter, language]) => language !== 'en' && letters.filter(l => l === letter).length * 2 >= letters.length,
        )
        .forEach(([, language]) => add(`language ${language}`, artist));
    });
  }
  return [...groups.values()];
};

/** Makes the columns of a table, one row of `size` numbers for each artist, of length 1 and square to each other. */
const straighten = (table: Float64Array, size: number): void => {
  for (let column = 0; column < size; column += 1) {
    // Twice, as the first pass leaves a little of the columns before.
    for (let other = 0; other < 2 * column; other += 1) {
      let along = 0;
      for (let row = 0; row < table.length; row += size) {
        along += (table[row + column] as number) * (table[row + (other % column)] as number);
      }
      for (let row = 0; row < table.length; row += size) {
        table[row + column] = (table[row + column] as number) - along * (table[row + (other % column)] as number);
      }
    }
    let square = 0;
    for (let row = 0; row < table.length; row += size) {
      square += (table[row + column] as number) ** 2;
    }
    for (let row = 0; row < table.length; row += size) {
      table[row + column] = (table[row + column] as number) / (Math.sqrt(square) || 1);
    }
  }
};

/** A table of numbers from -1 to 1, always the same for a seed: the same listening gives the same map. */
const anyTable = (seed: number, count: number): Float64Array =>
  Float64Array.from({ length: count }, (_, place) => 2 * luckOf(seed, String(place)) - 1);

/**
 * The few numbers of each artist that say best which artists go together in the rows: the strongest singular vectors,
 * each as long as it is strong, found by multiplying a table by the rows and back, over and over.
 */
const factorsOf = (rows: readonly MapRow[], artists: number): Float64Array => {
  const { numbers: size, turns } = ATLAS_PLAN.map;
  let table = anyTable(1, artists * size);
  straighten(table, size);
  let next = table;
  for (let turn = 0; turn < turns; turn += 1) {
    next = new Float64Array(artists * size);
    for (const row of rows) {
      const sum = new Float64Array(size);
      for (const [artist, weight] of row) {
        for (let column = 0; column < size; column += 1) {
          sum[column] = (sum[column] as number) + weight * (table[artist * size + column] as number);
        }
      }
      for (const [artist, weight] of row) {
        for (let column = 0; column < size; column += 1) {
          const at = artist * size + column;
          next[at] = (next[at] as number) + weight * (sum[column] as number);
        }
      }
    }
    if (turn < turns - 1) {
      table = next;
      straighten(table, size);
    }
  }
  // The last product has each column as long as the square of its strength.
  const strength = Array.from({ length: size }, (_, column) =>
    Math.sqrt(Math.hypot(...next.filter((__, at) => at % size === column))),
  );
  return next.map((value, at) => value / (strength[at % size] || 1));
};

/**
 * The numbers written a letter each. The axes are turned at random first: the first ones say the most, and with a few
 * letters for each number all of them say as much.
 */
const written = (factors: Float64Array): string => {
  const { numbers: size, widest } = ATLAS_PLAN.map;
  const turn = anyTable(2, size * size);
  straighten(turn, size);
  const middle = (MAP_LETTERS.length - 1) / 2;
  const letters: string[] = [];
  for (let start = 0; start < factors.length; start += size) {
    const own = factors.subarray(start, start + size);
    const length = Math.hypot(...own) || 1;
    for (let column = 0; column < size; column += 1) {
      const value = own.reduce((sum, factor, at) => sum + factor * (turn[at * size + column] as number), 0) / length;
      const share = Math.max(-1, Math.min(1, (value * Math.sqrt(size)) / widest));
      letters.push(MAP_LETTERS.charAt(Math.round(middle + share * middle)));
    }
  }
  return letters.join('');
};

/**
 * Makes the map of the artists of an atlas.
 *
 * @param atlas The atlas.
 * @param listeners The artists each person plays, by MusicBrainz id, the most played first.
 * @param similar The artists ListenBrainz finds near each one, by id, the nearest first.
 * @returns The map, with the artists in the order of the index.
 */
export const mapOf = (
  atlas: AtlasFiles,
  listeners: readonly (readonly string[])[],
  similar: Readonly<Record<string, readonly string[]>>,
): AtlasMapFile => {
  const places = new Map(
    atlas.pieces.flatMap(({ artists }) => artists.a.map((place, own) => [artists.id[own], place])),
  );
  const placed = (ids: readonly string[]): number[] => ids.flatMap(id => places.get(id) ?? []);
  const count = atlas.index.artists.n.length;
  const { most, weight } = ATLAS_PLAN.map.similar;
  const rows = [
    ...rowsOfLists(listeners.map(placed), count, 60).map(row => scaled(row, 1)),
    ...rowsOfLists(
      [...places].map(([id, place]) => [place, ...placed(similar[id as string] ?? []).slice(0, most)]),
      count,
      30,
    ).map(row => scaled(row, weight)),
    ...groupsOf(atlas).map(group =>
      scaled(
        group.map(artist => [artist, 1]),
        1,
      ),
    ),
  ].filter(row => row.length > 0);
  return { d: ATLAS_PLAN.map.numbers, v: written(factorsOf(rows, count)) };
};
