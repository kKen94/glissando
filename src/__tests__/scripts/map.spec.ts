import { describe, expect, it } from 'vitest';

import { ATLAS_PLAN, MAP_LETTERS } from '@constants';
import { closenessOf } from '@helpers';

import type { AtlasFiles } from '../../../scripts/atlas/atlas-build.model';
import { mapOf } from '../../../scripts/atlas/map';
import { FIRST_PIECE, INDEX } from '../_atlas-file';

/** An atlas of twelve artists with a song each: the first six of rock in English, the others of jazz in Italian. */
const ARTISTS = Array.from({ length: 12 }, (_, place) => `mbid-${place}`);
const isRock = (place: number): boolean => place < 6;
const ATLAS: AtlasFiles = {
  index: {
    ...INDEX,
    genres: [
      { f: ['rock'], s: ['grunge'] },
      { f: ['jazz'], s: [] },
    ],
    artists: {
      n: ARTISTS.map((_, place) => `Artist ${place}`),
      g: ARTISTS.map((_, place) => (isRock(place) ? 0 : 1)),
      p: ARTISTS.map(() => 0),
    },
  },
  pieces: [
    {
      artists: { a: ARTISTS.map((_, place) => place), id: ARTISTS, near: ARTISTS.map(() => []) },
      songs: {
        ...FIRST_PIECE.songs,
        t: ARTISTS.map((_, place) => `Song ${place}`),
        a: ARTISTS.map((_, place) => place),
        l: ARTISTS.map((_, place) => (isRock(place) ? 'e' : 'i')).join(''),
      },
    },
  ],
};

/** The artists closest to one, the closest first, without itself. */
const closestTo = (place: number, map: ReturnType<typeof mapOf>): number[] => {
  const closeness = closenessOf(ATLAS.index, map, new Map([[place, 1]]));
  return [...closeness.keys()]
    .filter(other => other !== place)
    .sort((a, b) => (closeness[b] as number) - (closeness[a] as number));
};

/** People who play three artists each, by their places. */
const people = (times: number, ...lists: number[][]): string[][] =>
  Array.from({ length: times }, () => lists.map(list => list.map(place => ARTISTS[place] as string))).flat();

describe('Given the map of the artists', () => {
  it('Then every artist has its numbers, a letter each, and the same listening gives the same map', () => {
    const map = mapOf(ATLAS, people(5, [0, 1, 2]), {});

    expect(map.d).toBe(ATLAS_PLAN.map.numbers);
    expect(map.v).toHaveLength(ARTISTS.length * map.d);
    expect([...map.v].every(letter => MAP_LETTERS.includes(letter))).toBe(true);
    expect(mapOf(ATLAS, people(5, [0, 1, 2]), {})).toEqual(map);
  });

  it('Then the artists the same people play are close, whatever their genres', () => {
    const map = mapOf(ATLAS, people(40, [0, 1, 11], [2, 3, 10], [4, 5, 9], [6, 7, 8]), {});

    expect(
      closestTo(0, map)
        .slice(0, 2)
        .sort((a, b) => a - b),
    ).toEqual([1, 11]);
    expect(
      closestTo(10, map)
        .slice(0, 2)
        .sort((a, b) => a - b),
    ).toEqual([2, 3]);
  });

  it('Then the artists somebody plays most say more of them than those they play least', () => {
    /** How much two artists go together on the map, when those who play both play them as the first of nine or the last. */
    const together = (list: number[]): number => {
      const map = mapOf(ATLAS, people(20, list, [0, 2], [1, 3]), {});
      const [one, other] = [0, 1].map(place =>
        Array.from(map.v.slice(place * map.d, (place + 1) * map.d), letter => MAP_LETTERS.indexOf(letter) - 7.5),
      ) as [number[], number[]];
      return (
        one.reduce((sum, value, at) => sum + value * (other[at] as number), 0) /
        Math.hypot(...one) /
        Math.hypot(...other)
      );
    };
    const others = [6, 7, 8, 9, 10, 11, 4];

    expect(together([0, 1, ...others])).toBeGreaterThan(together([...others, 0, 1]));
  });

  it('Then one nobody plays is close to those of its genre and language, and to those it is played with', () => {
    const played = people(5, [0, 1, 2], [6, 7, 8]);

    expect(
      closestTo(3, mapOf(ATLAS, played, {}))
        .slice(0, 5)
        .every(isRock),
    ).toBe(true);
    expect(
      closestTo(9, mapOf(ATLAS, played, {}))
        .slice(0, 5)
        .some(isRock),
    ).toBe(false);
    // An artist the atlas does not have says nothing.
    const similar = { 'mbid-3': ['mbid-4', 'nobody'], 'mbid-4': ['mbid-3'] };
    expect(closestTo(3, mapOf(ATLAS, [...played, ['nobody']], similar))[0]).toBe(4);
  });
});
