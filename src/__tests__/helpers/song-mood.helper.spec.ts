import { describe, expect, it } from 'vitest';

import {
  MOODS,
  MOOD_CONFIDENCE,
  SOUND_FEATURES,
  SOUND_LEVELS,
  TOP_LEVEL,
  WORDS_FOREIGN,
  WORDS_LEVELS,
} from '@constants';
import { moodConfidence, songLevels, soundLevels, wordsTrust } from '@helpers';
import type { SoundFeatures } from '@models';

import { levels } from '../_atlas';

const face = (id: string): number => MOODS.findIndex(mood => mood.id === id);

/** The faces of a mood, the strongest first. */
const ranked = (mood: readonly number[]): (string | undefined)[] =>
  mood
    .map((level, index) => ({ level, id: MOODS[index]?.id }))
    .sort((a, b) => b.level - a.level)
    .map(({ id }) => id);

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

describe('Given the numbers that tell a mood', () => {
  it('Then each face has its line: a start and three numbers with the words, a start and one per feature without', () => {
    expect(WORDS_LEVELS.map(line => line.length)).toEqual(MOODS.map(() => 4));
    expect(SOUND_LEVELS.map(line => line.length)).toEqual(MOODS.map(() => SOUND_FEATURES.length + 1));
  });
});

describe('Given the sound of a song', () => {
  it.each([
    ['a bright danceable song', SHAPE_OF_YOU, ['joy'], 'sadness'],
    ['a dark quiet ballad', BALLAD, ['sadness'], 'joy'],
    ['a dark loud track', DARK, ['power', 'tension'], 'joy'],
  ])('Then %s sounds first of all of its faces, and not at all of another', (_, song, first, none) => {
    const heard = soundLevels(song);

    expect(heard).toHaveLength(MOODS.length);
    expect(ranked(heard).slice(0, first.length)).toEqual(first);
    expect(heard[face(none)]).toBeLessThan(0.5);
  });

  it('Then no level goes below 0 nor above the top one, however far the sound goes', () => {
    const extremes = [0, 1].flatMap(valence =>
      [0, 1].flatMap(energy =>
        soundLevels(sound({ valence, energy, danceability: valence, acousticness: 1 - energy })),
      ),
    );

    expect(extremes.every(level => level >= 0 && level <= TOP_LEVEL)).toBe(true);
    expect(extremes).toContain(0);
  });
});

describe('Given how sure the reading of the words is, and the language of the page', () => {
  it.each([
    [2, 'it', 'it', 1],
    [2, 'en', 'it', 1],
    [2, 'fr', 'it', WORDS_FOREIGN],
    [1, 'it', 'it', 0.9],
    [0, 'it', 'it', 0.5],
    [2, null, 'en', WORDS_FOREIGN],
    [3, 'it', 'it', 0],
  ] as const)('Then confidence %i in %s read in %s is trusted %d', (confidence, lyrics, language, trust) => {
    expect(wordsTrust(confidence, lyrics, language)).toBeCloseTo(trust);
  });
});

describe('Given the sound and the words of a song', () => {
  it('Then without words, or without trust, the mood is the sound alone', () => {
    const heard = soundLevels(SHAPE_OF_YOU);

    expect(songLevels(SHAPE_OF_YOU, null, 1)).toEqual(heard);
    expect(songLevels(SHAPE_OF_YOU, levels({ sadness: 3 }), 0)).toEqual(heard);
  });

  it('Then the mood goes from the sound toward the words as far as they are trusted', () => {
    const words = levels({ sadness: 3 });
    const [none, half, all] = [0, 0.5, 1].map(trust => songLevels(BALLAD, words, trust)[face('sadness')] ?? Number.NaN);

    expect(half).toBeCloseTo(((none ?? 0) + (all ?? 0)) / 2);
    expect(all).toBeGreaterThan(none ?? 0);
  });

  it('Then a sound that is neither cheerful nor dark leaves the first word to the words', () => {
    const plain = sound({});

    expect(ranked(songLevels(plain, levels({ nostalgia: 3 }), 1))[0]).toBe('nostalgia');
    expect(ranked(songLevels(plain, levels({ wonder: 3 }), 1))[0]).toBe('wonder');
    expect(ranked(songLevels(plain, levels({ peace: 3 }), 1))[0]).toBe('peace');
  });

  it('Then words of power make a slow song strong, as in "We Are the Champions"', () => {
    const champions = sound({ valence: 0.18, energy: 0.44, danceability: 0.27, acousticness: 0.38 });

    expect(ranked(soundLevels(champions))[0]).not.toBe('power');
    expect(ranked(songLevels(champions, levels({ power: 3, joy: 2, tenderness: 1 }), 1))[0]).toBe('power');
  });

  it('Then an excited song is much less calm than a quiet one with the same words', () => {
    const words = levels({ peace: 3 });
    const calm = (energy: number): number => songLevels(sound({ energy }), words, 1)[face('peace')] ?? Number.NaN;

    expect(calm(0.2) - calm(1)).toBeGreaterThan(0.5);
  });
});

describe('Given how the mood of a song was found', () => {
  it.each([
    [0, false, MOOD_CONFIDENCE.sound],
    [0, true, MOOD_CONFIDENCE.instrumental],
    [1, false, 1],
    [0.5, false, 0.7],
  ])('Then trust %d, instrumental %s, gives confidence %d', (trust, instrumental, confidence) => {
    expect(moodConfidence(trust, instrumental)).toBeCloseTo(confidence);
  });
});
