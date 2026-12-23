import { describe, expect, it } from 'vitest';

import { MOODS, PATH } from '@constants';
import { byTurns, cheapestOf, crowding, sharedFaces } from '@helpers';
import type { PathRequest, ShownFaces, StopCandidate } from '@models';

import { levels } from '../_atlas';

const request = (change: Partial<PathRequest> = {}): PathRequest => ({
  feel: levels({ sadness: 3 }),
  goal: levels({ peace: 3 }),
  size: 20,
  preferences: {
    genres: {},
    decades: new Set(),
    lyrics: new Set(),
    artists: [],
    liked: new Set(),
    avoided: new Set(),
    listenedSongs: new Set(),
    listenedArtists: new Set(),
    nearTyped: new Set(),
    nearListened: new Set(),
    recent: [],
  },
  seed: 1,
  ...change,
});

describe('Given the two ends of a playlist', () => {
  const feel = levels({ sadness: 2, tension: 1 });
  const goal = levels({ peace: 2, power: 2 });

  it('Then several faces picked for one share its quarter of the list, and nothing is shared in the middle', () => {
    const both = request({ feel, goal });

    expect([0, 4].map(stop => sharedFaces(both, stop))).toEqual([
      { stops: 5, levels: feel },
      { stops: 5, levels: feel },
    ]);
    expect([5, 14].map(stop => sharedFaces(both, stop))).toEqual([undefined, undefined]);
    expect([15, 19].map(stop => sharedFaces(both, stop))).toEqual([
      { stops: 5, levels: goal },
      { stops: 5, levels: goal },
    ]);
  });

  it('Then a face picked alone shares nothing, and a list of one song is all arrival', () => {
    expect(sharedFaces(request(), 0)).toBeUndefined();
    expect(sharedFaces(request({ feel, goal, size: 1 }), 0)).toEqual({ stops: 1, levels: goal });
  });
});

describe('Given an end where several faces were picked', () => {
  const POWER = MOODS.findIndex(mood => mood.id === 'power');
  const PEACE = MOODS.findIndex(mood => mood.id === 'peace');
  // Twenty songs: the last five are the arrival.
  const both = request({ feel: levels({ tension: 2 }), goal: levels({ peace: 2, power: 2 }) });
  const strong = (count: number): ShownFaces => ({
    stops: Array.from({ length: count }, (_, index) => 15 + index),
    faces: Array.from({ length: count }, () => POWER),
  });

  it('Then a face costs nothing up to its share of the songs there, and each song beyond costs more', () => {
    const costs = [0, 1, 2, 3, 4].map(count => crowding(both, strong(count), 15 + count, POWER));

    expect(costs).toEqual([0, 0, 0, PATH.crowd, 2 * PATH.crowd]);
    expect(crowding(both, strong(4), 19, PEACE)).toBe(0);
  });

  it('Then the share follows the levels picked', () => {
    const mostlyCalm = { ...both, goal: levels({ peace: 3, power: 1 }) };

    // A quarter of five songs, rounded up, is two.
    expect(crowding(mostlyCalm, strong(1), 16, POWER)).toBe(0);
    expect(crowding(mostlyCalm, strong(2), 17, POWER)).toBe(PATH.crowd);
  });

  it('Then only the other songs of the same end count, and not the one whose place it takes', () => {
    const list = strong(4);

    expect(crowding(both, list, 16, POWER, 1)).toBe(PATH.crowd);
    expect(crowding(both, { ...list, stops: [0, 1, 2, 14] }, 19, POWER)).toBe(0);
  });

  it('Then nothing is shared in the middle, with one face picked, or by a face nobody picked', () => {
    const JOY = MOODS.findIndex(mood => mood.id === 'joy');

    expect(crowding(both, { stops: [10, 11, 12], faces: [POWER, POWER, POWER] }, 13, POWER)).toBe(0);
    expect(crowding({ ...both, goal: levels({ power: 2 }) }, strong(4), 19, POWER)).toBe(0);
    expect(crowding(both, { ...strong(4), faces: [JOY, JOY, JOY, JOY] }, 19, JOY)).toBe(0);
  });
});

describe('Given the songs near a stop', () => {
  const face = (id: string): number => MOODS.findIndex(mood => mood.id === id);
  const songs = (...faces: readonly string[]): StopCandidate[] =>
    faces.map((id, index) => ({ index, cost: index / 10, approximate: false, face: face(id) }));
  const kept = (candidates: readonly StopCandidate[], limit: number): number[] =>
    byTurns(candidates, { stops: 5, levels: levels({ peace: 2, power: 2 }) }, limit).map(({ index }) => index);

  it('Then at an end two faces share they are tried by turns, so the face few songs have is there', () => {
    const many = songs('power', 'power', 'power', 'power', 'peace', 'peace');

    expect(kept(many, 4)).toEqual([0, 1, 4, 5]);
    // The turns choose the songs; the cheapest of those kept still comes first.
    expect(kept(many, 5)).toEqual([0, 1, 2, 4, 5]);
    expect(kept(many, 9)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('Then the faces nobody picked take one turn together', () => {
    expect(kept(songs('joy', 'sadness', 'nostalgia', 'power', 'peace'), 3)).toEqual([0, 3, 4]);
  });

  it('Then the order they come in does not matter, at an end two faces share', () => {
    const many = songs('power', 'power', 'power', 'power', 'peace', 'peace');

    expect(kept([...many].reverse(), 4)).toEqual([0, 1, 4, 5]);
  });

  it.each([
    ['a few of many', 3, ['b', 'd', 'e']],
    ['all of them', 9, ['b', 'd', 'e', 'a', 'c']],
    ['none', 0, []],
  ] as const)('Then anywhere else the cheapest ones are kept, the cheapest first: %s', (_, limit, expected) => {
    const costs = [
      { name: 'a', cost: 5 },
      { name: 'b', cost: 1 },
      { name: 'c', cost: 9 },
      { name: 'd', cost: 2 },
      { name: 'e', cost: 2 },
    ];

    // "d" and "e" cost the same: the one that came first stays first.
    expect(cheapestOf(costs, limit).map(({ name }) => name)).toEqual(expected);
  });

  it('Then with thousands of songs the ones kept are those a full sort would give', () => {
    const many = Array.from({ length: 5000 }, (_, index) => ({ index, cost: (index * 7919) % 1009 }));

    expect(cheapestOf(many, 60)).toEqual([...many].sort((a, b) => a.cost - b.cost).slice(0, 60));
  });
});
