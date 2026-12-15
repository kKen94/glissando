import { describe, expect, it } from 'vitest';

import { MOODS } from '@constants';
import { fusedLevels, moodConfidence, soundReading, wordsTrust } from '@helpers';
import type { SoundFeatures } from '@models';

import { levels } from '../_atlas';

const face = (id: string): number => MOODS.findIndex(mood => mood.id === id);

const sound = (change: Partial<SoundFeatures>): SoundFeatures => ({
  valence: 0.5,
  energy: 0.5,
  danceability: 0.5,
  acousticness: 0.2,
  instrumentalness: 0,
  speechiness: 0.05,
  mode: 1,
  ...change,
});

/** Shape of You, as ReccoBeats measures it: bright, danceable, in a minor key. */
const SHAPE_OF_YOU = sound({ valence: 0.931, energy: 0.652, danceability: 0.825, acousticness: 0.581, mode: 0 });
/** A slow sad ballad: dark, quiet, acoustic, minor. */
const BALLAD = sound({ valence: 0.12, energy: 0.2, danceability: 0.3, acousticness: 0.8, mode: 0 });
/** A dark, loud, fast track. */
const DARK = sound({ valence: 0.15, energy: 0.92, danceability: 0.4, acousticness: 0.02, mode: 0 });

describe('Given the sound of a song', () => {
  it('Then a bright danceable song reads as joy, and as nothing sad', () => {
    const { levels: heard, energy } = soundReading(SHAPE_OF_YOU);

    expect(heard[face('joy')]).toBeGreaterThan(1.5);
    expect(heard[face('sadness')]).toBe(0);
    expect(heard[face('down')]).toBe(0);
    expect(energy).toBe(0.652);
  });

  it('Then a dark quiet ballad reads as sad, and a dark loud track as tense', () => {
    expect(soundReading(BALLAD).levels[face('sadness')]).toBeGreaterThan(1);
    expect(soundReading(BALLAD).levels[face('joy')]).toBe(0);
    expect(soundReading(DARK).levels[face('tension')]).toBeGreaterThan(1.5);
  });

  it('Then wonder is left to the words, and a spoken track halves what the sound says', () => {
    const sung = soundReading(SHAPE_OF_YOU).levels;
    const spoken = soundReading({ ...SHAPE_OF_YOU, speechiness: 0.8 }).levels;

    expect(sung[face('wonder')]).toBeNull();
    expect(spoken[face('joy')]).toBeCloseTo((sung[face('joy')] ?? 0) / 2);
  });

  it('Then a face that prefers a key loses some of its level in the other key', () => {
    const minor = soundReading(BALLAD).levels[face('sadness')] ?? 0;
    const major = soundReading({ ...BALLAD, mode: 1 }).levels[face('sadness')] ?? 0;

    expect(major).toBeLessThan(minor);
  });
});

describe('Given how sure the reading of the words is, and the language of the page', () => {
  it.each([
    [2, 'it', 'it', 1],
    [2, 'en', 'it', 0.7],
    [2, 'fr', 'it', 0.4],
    [1, 'it', 'it', 0.5],
    [0, 'it', 'it', 0],
    [2, null, 'en', 0.4],
  ] as const)('Then confidence %i in %s read in %s is trusted %d', (confidence, lyrics, language, trust) => {
    expect(wordsTrust(confidence, lyrics, language)).toBeCloseTo(trust);
  });
});

describe('Given the sound and the words of a song', () => {
  it('Then without words, or without trust, the mood is the sound alone', () => {
    const heard = soundReading(SHAPE_OF_YOU);
    const alone = heard.levels.map(level => level ?? 0);

    expect(fusedLevels(heard, null, 1)).toEqual(alone);
    expect(fusedLevels(heard, levels({ sadness: 3 }), 0)).toEqual(alone);
  });

  it('Then cheerful music with sad words the reader is sure of comes out sad', () => {
    const fused = fusedLevels(soundReading(SHAPE_OF_YOU), levels({ sadness: 3, down: 2 }), 1);

    expect(fused[face('sadness')]).toBeGreaterThanOrEqual(2);
    expect(fused[face('joy')]).toBeLessThan(soundReading(SHAPE_OF_YOU).levels[face('joy')] ?? 0);
  });

  it('Then wonder comes from the words, as much as they are trusted', () => {
    expect(fusedLevels(soundReading(SHAPE_OF_YOU), levels({ wonder: 3 }), 0.5)[face('wonder')]).toBe(1.5);
  });

  it('Then down and peace stay low in an excited song, whatever the words say', () => {
    const fused = fusedLevels(soundReading(sound({ energy: 1 })), levels({ down: 3, peace: 3 }), 1);

    expect(fused[face('down')]).toBeLessThanOrEqual(0.5);
    expect(fused[face('peace')]).toBeLessThanOrEqual(0.5);
  });
});

describe('Given how the mood of a song was found', () => {
  it.each([
    [0, false, 0.4],
    [0, true, 0.7],
    [1, false, 1],
    [0.5, false, 0.7],
  ])('Then trust %d, instrumental %s, gives confidence %d', (trust, instrumental, confidence) => {
    expect(moodConfidence(trust, instrumental)).toBeCloseTo(confidence);
  });
});
