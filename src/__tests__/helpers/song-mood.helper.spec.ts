import { describe, expect, it } from 'vitest';

import { FELT_LEVELS, MOODS, MOOD_CONFIDENCE, SOUND_FEATURES, SOUND_LEVELS, SOUND_SHARE, TOP_LEVEL } from '@constants';
import { isSadSong, moodConfidence, songLevels, soundLevels } from '@helpers';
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
  it('Then each face has its two lines: one from what listeners feel, one from the sound', () => {
    expect(FELT_LEVELS.map(line => line.length)).toEqual(MOODS.map(() => 2));
    expect(SOUND_LEVELS.map(line => line.length)).toEqual(MOODS.map(() => SOUND_FEATURES.length + 1));
  });
});

describe('Given the sound of a song', () => {
  it.each([
    ['a bright danceable song', SHAPE_OF_YOU, 'joy', 'sadness'],
    ['a dark quiet ballad', BALLAD, 'nostalgia', 'joy'],
    ['a dark loud track', DARK, 'power', 'peace'],
  ])('Then %s sounds first of all of one face, and hardly of another', (_, song, first, last) => {
    const heard = soundLevels(song);

    expect(heard).toHaveLength(MOODS.length);
    expect(ranked(heard)[0]).toBe(first);
    expect(heard[face(last)]).toBeLessThan(0.6);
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

describe('Given what listeners feel with a song', () => {
  it('Then without it the mood is the sound alone, and with it the sound keeps its share', () => {
    const felt = levels({ sadness: 3 });
    const [start = Number.NaN, each = Number.NaN] = FELT_LEVELS[face('sadness')] ?? [];
    const heard = soundLevels(SHAPE_OF_YOU)[face('sadness')] ?? Number.NaN;

    expect(songLevels(SHAPE_OF_YOU, null)).toEqual(soundLevels(SHAPE_OF_YOU));
    expect(songLevels(SHAPE_OF_YOU, felt)[face('sadness')]).toBeCloseTo(
      SOUND_SHARE * heard + (1 - SOUND_SHARE) * Math.min(TOP_LEVEL, start + 3 * each),
    );
  });

  it('Then the face they feel most leads, against a sound that says otherwise', () => {
    // "We Are the Champions": slow and not bright, and it makes people feel strong.
    const champions = sound({ valence: 0.18, energy: 0.44, danceability: 0.27, acousticness: 0.38 });

    expect(ranked(soundLevels(champions))[0]).not.toBe('power');
    expect(ranked(songLevels(champions, levels({ power: 8 / 3, joy: 1, nostalgia: 4 / 3 })))[0]).toBe('power');
    expect(ranked(songLevels(SHAPE_OF_YOU, levels({ peace: 2 })))[0]).toBe('peace');
  });
});

describe('Given how strongly listeners feel a song as sad', () => {
  it.each([
    ['sadness many feel, more than anything else', { sadness: 8 / 3, nostalgia: 2 }, true],
    ['down as much as nostalgia', { down: 5 / 3, nostalgia: 5 / 3 }, true],
    ['a little sadness under a lot of nostalgia', { sadness: 4 / 3, nostalgia: 3 }, false],
    ['sadness few feel, and nothing else', { sadness: 1 }, false],
    ['sadness and an equal tension', { sadness: 2, tension: 2 }, true],
  ])('Then %s makes it a sad song, or not', (_, felt, sad) => {
    expect(isSadSong(levels(felt))).toBe(sad);
  });
});

describe('Given how the mood of a song was found', () => {
  it('Then it is surer the better the reader knew the song, and the least sure from the sound alone', () => {
    expect([0, 1, 2].map(moodConfidence)).toEqual([...MOOD_CONFIDENCE.felt]);
    expect(moodConfidence(null)).toBe(MOOD_CONFIDENCE.sound);
    expect(moodConfidence(null)).toBeLessThan(moodConfidence(0));
    // A number the atlas does not use says nothing of what the reader knew.
    expect(moodConfidence(3)).toBe(MOOD_CONFIDENCE.sound);
  });
});
