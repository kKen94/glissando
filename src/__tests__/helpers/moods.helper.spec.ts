import { describe, expect, it } from 'vitest';

import { MOODS, NEUTRAL_COLOR, NO_MOODS, PATH } from '@constants';
import { hasMood, moodColor, pickedMoods, shownFace, strongestFaces, strongestMoods } from '@helpers';

const levels = (picked: Readonly<Record<string, number>>): number[] => MOODS.map(mood => picked[mood.id] ?? 0);

/** The emoji of the face a song shows at a stop. */
const faceOf = (song: readonly number[], stop: readonly number[]): string | undefined =>
  MOODS[shownFace(song, stop)]?.emoji;

describe('Given the levels of a mood', () => {
  it('Then no face is picked at first', () => {
    expect(hasMood(NO_MOODS)).toBe(false);
    expect(hasMood(levels({ peace: 1 }))).toBe(true);
  });

  describe('When the faces picked are listed', () => {
    it('Then each has its name and how much of it, in the order of the scale', () => {
      expect(pickedMoods(levels({ joy: 1, sadness: 3 }))).toEqual([
        { id: 'sadness', emoji: '💧', name: 'moods.sadness', level: 3, levelName: 'moods.level.3' },
        { id: 'joy', emoji: '☀️', name: 'moods.joy', level: 1, levelName: 'moods.level.1' },
      ]);
      expect(pickedMoods(NO_MOODS)).toEqual([]);
    });

    it('Then levels that name no face or no level count as none', () => {
      expect(pickedMoods([0, 4])).toEqual([]);
      expect(pickedMoods(Array.from({ length: 11 }, (_, face) => (face === 10 ? 1 : 0)))).toEqual([]);
    });
  });

  describe('When a name is made of the strongest faces', () => {
    it('Then the strongest comes first, and a tie goes to the face earlier in the scale', () => {
      expect(strongestFaces(levels({ joy: 1, sadness: 3, down: 1 }))).toBe('💧🌧️');
      expect(strongestFaces(levels({ joy: 2 }))).toBe('☀️');
      expect(strongestFaces(NO_MOODS)).toBe('');
      expect(strongestMoods(levels({ joy: 1, peace: 2, down: 3 }), 3).map(mood => mood.id)).toEqual([
        'down',
        'peace',
        'joy',
      ]);
    });
  });

  describe('When a song of the playlist shows its face', () => {
    it('Then it shows its own strongest face, not the face of its stop', () => {
      expect(faceOf(levels({ sadness: 3, nostalgia: 2 }), levels({ peace: 3 }))).toBe('💧');
      expect(faceOf(levels({ down: 1, joy: 2 }), levels({ down: 3 }))).toBe('☀️');
    });

    it('Then a tie goes to the face its stop is most about, then to the face earlier in the scale', () => {
      const torn = levels({ sadness: 3, nostalgia: 3 });

      expect(faceOf(torn, levels({ sadness: 1, nostalgia: 2 }))).toBe('🌅');
      expect(faceOf(torn, levels({ sadness: 2.5 }))).toBe('💧');
      expect(faceOf(torn, NO_MOODS)).toBe('💧');
      // Nearly as strong is as strong: the sound moves a face by less than a reader can tell apart.
      expect(faceOf(levels({ sadness: 3, nostalgia: 3 - PATH.tie / 2 }), levels({ nostalgia: 2 }))).toBe('🌅');
      expect(faceOf(levels({ sadness: 3, nostalgia: 3 - PATH.tie / 2 }), NO_MOODS)).toBe('💧');
      expect(faceOf(levels({ sadness: 3, nostalgia: 3 - 2 * PATH.tie }), levels({ nostalgia: 2 }))).toBe('💧');
    });

    it('Then a song without any face shows the face its stop is most about', () => {
      expect(faceOf(NO_MOODS, levels({ joy: 1.5, peace: 0.5 }))).toBe('☀️');
      expect(faceOf([], [])).toBe('🌧️');
    });
  });

  describe('When the color of a mood is mixed', () => {
    it('Then each face weighs by its level, and no face gives the neutral color', () => {
      expect(moodColor(NO_MOODS)).toBe(NEUTRAL_COLOR);
      expect(moodColor(levels({ joy: 2 }))).toBe('rgb(242, 189, 18)');
      expect(moodColor(levels({ sadness: 1, joy: 1 }))).toBe('rgb(152, 156, 121)');
    });

    it('Then a list shorter than the faces counts the missing ones as none', () => {
      expect(moodColor([0, 3])).toBe('rgb(61, 123, 224)');
      expect(strongestFaces([0, 3])).toBe('💧');
    });
  });
});
