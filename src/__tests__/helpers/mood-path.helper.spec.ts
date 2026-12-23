import { describe, expect, it } from 'vitest';

import { MOODS, PATH } from '@constants';
import {
  arousalOf,
  askedLevels,
  energyFit,
  fitsEnd,
  foreignLead,
  isHeavy,
  leadsWith,
  luckOf,
  missesStop,
  moodDistance,
  pathStops,
  seededRandom,
  smoothLevels,
  startStay,
  stopDistance,
  stopLevels,
  valenceOf,
} from '@helpers';

import { levels } from '../_atlas';

describe('Given the levels of a mood', () => {
  it('Then each face lends a quarter of itself to the other faces of its family', () => {
    expect(smoothLevels(levels({ sadness: 2 }))).toEqual(levels({ sadness: 2, down: 0.5 }));
    expect(smoothLevels(levels({ peace: 2 }))).toEqual(
      levels({ peace: 2, nostalgia: 0.5, tenderness: 0.5, elsewhere: 0.5 }),
    );
    expect(smoothLevels(levels({ tension: 3 }))).toEqual(levels({ tension: 3 }));
  });

  it('Then two moods of one family are nearer than two of different families', () => {
    const sad = smoothLevels(levels({ sadness: 3 }));

    expect(moodDistance(sad, smoothLevels(levels({ down: 3 })))).toBeLessThan(
      moodDistance(sad, smoothLevels(levels({ joy: 3 }))),
    );
    expect(moodDistance(sad, sad)).toBe(0);
  });

  it('Then its valence follows its strongest faces, its arousal weighs them all, and no mood has neither', () => {
    expect(valenceOf(levels({ sadness: 3 }))).toBe(-1);
    expect(valenceOf(levels({ joy: 1, sadness: 1 }))).toBe(0);
    // Many pleasant faces in the background do not make a sad song pleasant.
    expect(valenceOf(levels({ sadness: 2.7, nostalgia: 2, tenderness: 1.5, joy: 0.3 }))).toBeLessThan(0);
    expect(arousalOf(levels({ power: 3 }))).toBeCloseTo(0.8);
    expect([valenceOf(levels({})), arousalOf(levels({}))]).toEqual([0, 0]);
  });

  it('Then a mood is heavy when its sad or tense faces weigh more than the calm and vital ones', () => {
    expect(isHeavy(levels({ sadness: 2, peace: 1 }))).toBe(true);
    expect(isHeavy(levels({ tension: 2 }))).toBe(true);
    expect(isHeavy(levels({ peace: 2, sadness: 1 }))).toBe(false);
  });
});

describe('Given a song and the faces of a mood', () => {
  const ARRIVAL = levels({ peace: 2, power: 2 });
  const LOVE_SONG = levels({ tenderness: 2.5, power: 1.5 });

  it('Then the song leads with a face of the mood when that face is its strongest, or as strong', () => {
    expect(leadsWith(levels({ power: 2, tenderness: 1 }), ARRIVAL)).toBe(true);
    expect(leadsWith(levels({ power: 2, tenderness: 2 }), ARRIVAL)).toBe(true);
    expect(leadsWith(levels({ power: 2, tenderness: 2 + PATH.tie / 2 }), ARRIVAL)).toBe(true);
    expect(leadsWith(levels({ power: 2, tenderness: 2 + 2 * PATH.tie }), ARRIVAL)).toBe(false);
    expect(leadsWith(LOVE_SONG, ARRIVAL)).toBe(false);
    expect(leadsWith(levels({ power: 2 }), levels({}))).toBe(false);
  });

  it('Then a song leads with a face its stop has not by how much that face is above the faces the stop has', () => {
    expect(foreignLead(LOVE_SONG, ARRIVAL)).toBe(1);
    expect(foreignLead(levels({ power: 2, tenderness: 1 }), ARRIVAL)).toBe(0);
    // The last trace of the start is a face of the stop from the floor up.
    expect(foreignLead(levels({ tension: 1 }), levels({ tension: PATH.faceFloor - 0.01, peace: 2 }))).toBe(1);
    expect(foreignLead(levels({ tension: 1 }), levels({ tension: PATH.faceFloor, peace: 2 }))).toBe(0);
  });
});

describe('Given a song and the mood of a stop', () => {
  const SAD = levels({ sadness: 2 });

  it('Then a face the stop has not counts much less than one it has', () => {
    expect(stopDistance(SAD, SAD)).toBe(0);
    expect(stopDistance(levels({}), SAD)).toBeCloseTo(Math.sqrt(4 / 10));
    expect(stopDistance(levels({ sadness: 2, nostalgia: 2 }), SAD)).toBeCloseTo(Math.sqrt((PATH.extra * 4) / 10));
    // A trace of a face, under the floor, is not a face the stop has.
    expect(stopDistance(SAD, levels({ sadness: 2, peace: 0.2 }))).toBeCloseTo(Math.sqrt((PATH.extra * 0.04) / 10));
  });

  it.each([
    ['the face at its level', { peace: 2 }, { peace: 2 }, false],
    ['the face at half its level', { peace: 1 }, { peace: 2 }, false],
    ['the face under half its level', { peace: 0.9 }, { peace: 2 }, true],
    ['another face', { power: 3 }, { peace: 1 }, true],
    ['the face, and another a level above it', { peace: 1.5, sadness: 2.5 }, { peace: 2 }, true],
    ['one of the two faces', { power: 3 }, { peace: 3, power: 3 }, false],
    ['nothing, where the stop has nothing either', {}, {}, false],
  ])('Then a song with %s misses the stop, or not', (_, song, stop, misses) => {
    expect(missesStop(levels(song), levels(stop))).toBe(misses);
  });

  it('Then a song that has the face and another is nearer than a song that has the face only faintly', () => {
    const sadAndDown = levels({ sadness: 2, down: 2 });
    const faint = levels({ sadness: 0.5 });

    expect(stopDistance(sadAndDown, SAD)).toBeLessThan(stopDistance(faint, SAD));
    // And so is one that has the face with a little of all the others, as most songs do.
    const full = MOODS.map(mood => (mood.id === 'sadness' ? 2 : 1));
    expect(stopDistance(full, SAD)).toBeLessThan(stopDistance(levels({ sadness: 0.8 }), SAD));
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

  it.each([
    ['a little of a face is a clear face', { joy: 1 }, { joy: 1.7 }],
    ['a lot of it stays as it is', { joy: 2 }, { joy: 2 }],
    ['very much of it is what the strongest songs have', { joy: 3 }, { joy: 2.3 }],
    ['the other faces keep their share', { tension: 3, down: 1 }, { tension: 2.3, down: 0.77 }],
    ['two faces picked alike stay alike', { peace: 1, power: 1 }, { peace: 1.7, power: 1.7 }],
    ['no face is nothing to look for', {}, {}],
  ])('Then %s', (_, picked, asked) => {
    const found = askedLevels(levels(picked)).map(level => Number(level.toFixed(2)));

    expect(found).toEqual(levels(asked));
  });

  it('Then the stops stay at the start, glide in even steps, and stay at the arrival for two songs', () => {
    const stops = pathStops(SAD, CALM, 8);
    const peace = stops.map(stop => stop[4]);

    expect(stops).toHaveLength(8);
    expect(stops[0]).toEqual(askedLevels(SAD));
    expect(stops.slice(-2)).toEqual([askedLevels(CALM), askedLevels(CALM)]);
    expect(peace.slice(1, 6).map(level => level?.toFixed(2))).toEqual(['0.38', '0.77', '1.15', '1.53', '1.92']);
  });

  it('Then three songs or fewer go from the start to the arrival, and one song is the arrival', () => {
    expect(pathStops(SAD, CALM, 3).map(stop => stop[4]?.toFixed(2))).toEqual(['0.00', '1.15', '2.30']);
    expect(pathStops(SAD, CALM, 1)).toEqual([askedLevels(CALM)]);
  });

  it('Then a stop past the last one, of a list made for more songs, counts as the last', () => {
    const stops = pathStops(SAD, CALM, 8);

    expect(stopLevels(stops, 2)).toBe(stops[2]);
    expect(stopLevels(stops, 19)).toBe(stops[7]);
  });

  it('Then near a pleasant end no unpleasant or bittersweet song fits, near an unpleasant one no pleasant song', () => {
    expect(fitsEnd(levels({ joy: 2 }), CALM)).toBe(true);
    expect(fitsEnd(levels({ sadness: 2 }), CALM)).toBe(false);
    expect(fitsEnd(levels({ joy: 2, sadness: 2 }), CALM)).toBe(false);
    expect(fitsEnd(levels({ joy: 2 }), SAD)).toBe(false);
    expect(fitsEnd(levels({ down: 2 }), SAD)).toBe(true);
    expect(fitsEnd(levels({ sadness: 2.7, nostalgia: 2, tenderness: 1.5, peace: 0.7 }), SAD)).toBe(true);
    expect(fitsEnd(levels({ sadness: 2, nostalgia: 2 + PATH.tie / 2 }), SAD)).toBe(true);
    expect(fitsEnd(levels({ sadness: 1, joy: 2 }), SAD)).toBe(false);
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

  it('Then a song has its own luck, the same each time, and another one with another seed', () => {
    const lucks = Array.from({ length: 400 }, (_, index) => luckOf(7, `Song ${index} — Artist`));
    const mean = lucks.reduce((sum, luck) => sum + luck, 0) / lucks.length;

    expect(luckOf(7, 'Song 0 — Artist')).toBe(lucks[0]);
    expect(luckOf(8, 'Song 0 — Artist')).not.toBe(lucks[0]);
    expect(lucks.every(luck => luck >= 0 && luck < 1)).toBe(true);
    expect(new Set(lucks).size).toBe(lucks.length);
    expect(Math.abs(mean - 0.5)).toBeLessThan(0.05);
  });
});
