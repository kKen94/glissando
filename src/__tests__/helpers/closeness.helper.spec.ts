import { describe, expect, it } from 'vitest';

import { CLOSENESS, MAP_LETTERS } from '@constants';
import { closenessOf, toldArtists } from '@helpers';
import type { AtlasIndexFile, AtlasMapFile } from '@models';

import { INDEX, MAP, indexOf } from '../_atlas-file';

/** The index of so many artists of one language, with as many songs each. */
const alike = (count: number): AtlasIndexFile =>
  indexOf([{}], { n: Array.from({ length: count }, () => ''), g: [], p: Array.from({ length: count }, () => 0) });

/** The artists of the map in the order of their closeness, the closest first, for what each artist told counts. */
const order = (told: Readonly<Record<number, number>>): number[] => {
  const weights = new Map(Object.entries(told).map(([place, weight]): [number, number] => [Number(place), weight]));
  const closeness = closenessOf(alike(5), MAP, weights);
  return [...closeness.keys()].sort((a, b) => (closeness[b] as number) - (closeness[a] as number));
};

describe('Given how close the artists of the atlas are to those a person plays or typed', () => {
  it('Then the closest is the artist itself, then those near it on the map, and the farthest is 0', () => {
    const closeness = closenessOf(alike(5), MAP, new Map([[1, 1]]));

    expect(order({ 1: 1 }).slice(0, 3)).toEqual([1, 2, 4]);
    expect(closeness[1]).toBe(1);
    expect(closeness[3]).toBeCloseTo(0);
  });

  it('Then each artist counts as much as it was told, and one across the map takes nothing from the others', () => {
    expect(order({ 0: 1, 1: 0.2 }).slice(0, 2)).toEqual([0, 4]);
    expect(order({ 0: 0.2, 1: 1 }).slice(0, 2)).toEqual([1, 2]);
    // The artist across from the first is the second told: both are close, and so is the one next to the first.
    expect(order({ 0: 1, 3: 1 }).slice(0, 3).sort()).toEqual([0, 3, 4]);
  });

  it('Then the closeness falls fast among the first and slowly among the last', () => {
    const count = 9_650;
    const letters = Array.from({ length: count }, (_, place) => {
      const angle = (Math.PI * place) / count;
      return [Math.cos(angle), Math.sin(angle)]
        .map(value => MAP_LETTERS[Math.round(((value + 1) / 2) * (MAP_LETTERS.length - 1))])
        .join('');
    });
    const map = { d: 2, v: letters.join('') };
    const closeness = [...closenessOf(alike(count), map, new Map([[0, 1]]))].sort((a, b) => b - a);

    expect(closeness[CLOSENESS.near]).toBeCloseTo(0.87, 2);
    expect(closeness[360]).toBeCloseTo(CLOSENESS.piece, 2);
    expect(closeness[360]).toBeGreaterThanOrEqual(CLOSENESS.piece);
    expect(closeness.at(-1)).toBeCloseTo(0);
  });
});

describe('Given a person who plays artists of more than one language', () => {
  /** Two hundred Italian artists at one point of the map, then a thousand English ones all around it. */
  const map: AtlasMapFile = {
    d: 2,
    v: Array.from({ length: 1200 }, (_, place) => {
      const angle = place < 200 ? 0 : (2 * Math.PI * (place - 200)) / 1000;
      return [Math.cos(angle), Math.sin(angle)].map(value => MAP_LETTERS[Math.round((value + 1) * 7.5)]).join('');
    }).join(''),
  };
  const artists = {
    n: map.v.match(/../g) ?? [],
    g: [],
    p: Array.from({ length: 1200 }, (_, place) => (place < 200 ? 0 : 1)),
  };
  /** How many of the hundred closest are Italian, for what an Italian artist and an English one a turn away count. */
  const italian = (one: number, other: number, songs = 2000): number => {
    const index = indexOf([{ n: songs, l: { it: songs } }, { n: 10_000 }], artists);
    const closeness = closenessOf(
      index,
      map,
      new Map(
        [
          [0, one],
          [450, other],
        ].filter(([, weight]) => weight !== 0) as [number, number][],
      ),
    );
    return [...closeness.keys()]
      .sort((a, b) => (closeness[b] as number) - (closeness[a] as number))
      .slice(0, 100)
      .filter(place => place < 200).length;
  };

  it('Then the closest artists are of each language as much as those they play, however near each other', () => {
    expect(italian(1, 1)).toBe(50);
    expect(italian(3, 1)).toBe(75);
    expect(italian(1, 4)).toBe(20);
  });

  it('Then with more songs for each artist of a language, fewer artists of it are as close', () => {
    // Four times the songs for each Italian artist.
    const few = italian(1, 1, 8000);

    expect(few).toBeGreaterThan(17);
    expect(few).toBeLessThan(23);
  });

  it('Then an artist of a language they do not play is not close, and nor is one across the map', () => {
    // 883 told: Max Pezzali is near it, Verdena a little but in English for this atlas, and both Queen across the map.
    const closeness = closenessOf(INDEX, MAP, new Map([[1, 1]]));

    expect(closeness.map(value => value > 0)).toEqual([false, true, true, false, false]);
  });
});

describe('Given the artists a person plays and those they typed', () => {
  const places: Readonly<Record<string, readonly number[]>> = { queen: [0, 3], '883': [1], maxpezzali: [2] };
  const told = (played: Readonly<Record<string, number>>, typed: readonly string[] = []): Record<number, number> =>
    Object.fromEntries(toldArtists(new Map(Object.entries(played)), typed, name => places[name] ?? []));

  it('Then each counts by how much they play it, all of them together as much as one typed', () => {
    expect(told({ queen: 6, maxpezzali: 2 })).toEqual({ 0: 0.75, 2: 0.25 });
    expect(told({ queen: 6, maxpezzali: 2 }, ['883'])).toEqual({ 0: 0.75, 1: 1, 2: 0.25 });
    expect(told({ queen: 6, maxpezzali: 2 }, ['maxpezzali'])).toEqual({ 0: 0.75, 2: 1.25 });
    expect(told({}, ['queen', '883'])).toEqual({ 0: 1, 1: 1 });
  });

  it('Then one the atlas does not have counts nothing, and only those they play most count', () => {
    expect(told({ nobody: 5 }, ['no one'])).toEqual({});
    expect(told({ nobody: 5, queen: 1 })).toEqual({ 0: 1 });
    const many = new Map(Array.from({ length: CLOSENESS.told + 20 }, (_, place) => [`${place}`, place + 1]));
    const kept = toldArtists(many, [], name => [Number(name)]);

    expect([...kept.keys()].sort((a, b) => a - b)[0]).toBe(20);
    expect(kept.size).toBe(CLOSENESS.told);
  });
});
