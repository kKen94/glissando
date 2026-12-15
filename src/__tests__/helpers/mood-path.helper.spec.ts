import { describe, expect, it } from 'vitest';

import {
  arousalOf,
  energyFit,
  fitsEnd,
  isHeavy,
  moodDistance,
  pathStops,
  seededRandom,
  smoothLevels,
  startStay,
  valenceOf,
} from '@helpers';

import { levels } from '../_atlas';

describe('Given the levels of a mood', () => {
  it('Then each face lends half of itself to the other faces of its family', () => {
    expect(smoothLevels(levels({ sadness: 2 }))).toEqual(levels({ sadness: 2, down: 1 }));
    expect(smoothLevels(levels({ peace: 2 }))).toEqual(levels({ peace: 2, nostalgia: 1, tenderness: 1, elsewhere: 1 }));
    expect(smoothLevels(levels({ tension: 3 }))).toEqual(levels({ tension: 3 }));
  });

  it('Then two moods of one family are nearer than two of different families', () => {
    const sad = smoothLevels(levels({ sadness: 3 }));

    expect(moodDistance(sad, smoothLevels(levels({ down: 3 })))).toBeLessThan(
      moodDistance(sad, smoothLevels(levels({ joy: 3 }))),
    );
    expect(moodDistance(sad, sad)).toBe(0);
  });

  it('Then its valence and arousal weigh each face by its level, and no mood has neither', () => {
    expect(valenceOf(levels({ sadness: 3 }))).toBe(-1);
    expect(valenceOf(levels({ joy: 1, sadness: 1 }))).toBe(0);
    expect(arousalOf(levels({ power: 3 }))).toBeCloseTo(0.8);
    expect([valenceOf(levels({})), arousalOf(levels({}))]).toEqual([0, 0]);
  });

  it('Then a mood is heavy when its sad or tense faces weigh more than the calm and vital ones', () => {
    expect(isHeavy(levels({ sadness: 2, peace: 1 }))).toBe(true);
    expect(isHeavy(levels({ tension: 2 }))).toBe(true);
    expect(isHeavy(levels({ peace: 2, sadness: 1 }))).toBe(false);
  });
});

describe('Given the start and the arrival of a playlist', () => {
  const SAD = levels({ sadness: 3 });
  const CALM = levels({ peace: 3 });

  it('Then a heavy start stays one song, a light one two, and short lists glide at once', () => {
    expect(startStay(SAD, 20)).toBe(1);
    expect(startStay(CALM, 20)).toBe(2);
    expect(startStay(CALM, 3)).toBe(0);
  });

  it('Then the stops stay at the start, glide in even steps, and stay at the arrival for two songs', () => {
    const stops = pathStops(SAD, CALM, 8);
    const peace = stops.map(stop => stop[4]);

    expect(stops).toHaveLength(8);
    expect(stops[0]).toEqual(SAD);
    expect(stops.slice(-2)).toEqual([CALM, CALM]);
    expect(peace.slice(1, 6).map(level => level?.toFixed(2))).toEqual(['0.50', '1.00', '1.50', '2.00', '2.50']);
  });

  it('Then three songs or fewer go from the start to the arrival, and one song is the arrival', () => {
    expect(pathStops(SAD, CALM, 3).map(stop => stop[4])).toEqual([0, 1.5, 3]);
    expect(pathStops(SAD, CALM, 1)).toEqual([CALM]);
  });

  it('Then near a pleasant end no unpleasant or bittersweet song fits, near an unpleasant one no pleasant song', () => {
    expect(fitsEnd(levels({ joy: 2 }), CALM)).toBe(true);
    expect(fitsEnd(levels({ sadness: 2 }), CALM)).toBe(false);
    expect(fitsEnd(levels({ joy: 2, sadness: 2 }), CALM)).toBe(false);
    expect(fitsEnd(levels({ joy: 2 }), SAD)).toBe(false);
    expect(fitsEnd(levels({ down: 2 }), SAD)).toBe(true);
    expect(fitsEnd(levels({ sadness: 3 }), levels({ joy: 1, sadness: 1 }))).toBe(true);
  });
});

describe('Given the arousal and the energy of songs', () => {
  it('Then the straight line that fits them gives the energy of a mood, or the default one when they cannot tell', () => {
    expect(
      energyFit([
        [-1, 0],
        [1, 1],
      ]),
    ).toEqual({ base: 0.5, slope: 0.5 });
    expect(energyFit([[0.3, 0.9]])).toEqual({ base: 0.5, slope: 0.5 });
    expect(energyFit([])).toEqual({ base: 0.5, slope: 0.5 });
    const fit = energyFit([
      [0, 0.2],
      [1, 0.6],
    ]);
    expect([fit.base, fit.slope].map(value => value.toFixed(2))).toEqual(['0.20', '0.40']);
  });
});

describe('Given a seed', () => {
  it('Then the same seed gives the same numbers, from 0 to 1', () => {
    const a = seededRandom(7);
    const b = seededRandom(7);
    const numbers = Array.from({ length: 5 }, () => a());

    expect(numbers).toEqual(Array.from({ length: 5 }, () => b()));
    expect(numbers.every(value => value >= 0 && value < 1)).toBe(true);
    expect(seededRandom(8)()).not.toBe(numbers[0]);
  });
});
