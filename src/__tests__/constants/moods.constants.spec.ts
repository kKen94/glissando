import { describe, expect, it } from 'vitest';

import { MOODS, NEUTRAL_COLOR, NO_MOODS, hasMood, moodColor, strongestFaces } from '@constants';

const levels = (picked: Readonly<Record<string, number>>): number[] => MOODS.map(mood => picked[mood.id] ?? 0);

describe('Given the moods', () => {
  it('Then there are ten faces, each with its own emoji and color', () => {
    expect(MOODS).toHaveLength(10);
    expect(new Set(MOODS.map(mood => mood.emoji)).size).toBe(10);
    expect(new Set(MOODS.map(mood => mood.color)).size).toBe(10);
  });

  it('Then no face is picked at first', () => {
    expect(hasMood(NO_MOODS)).toBe(false);
    expect(hasMood(levels({ peace: 1 }))).toBe(true);
  });

  describe('When a name is made of the strongest faces', () => {
    it('Then the strongest comes first, and a tie goes to the face earlier in the scale', () => {
      expect(strongestFaces(levels({ joy: 1, sadness: 3, down: 1 }))).toBe('😢😞');
      expect(strongestFaces(levels({ joy: 2 }))).toBe('😄');
      expect(strongestFaces(NO_MOODS)).toBe('');
      expect(strongestFaces(levels({ joy: 1, peace: 2, down: 3 }), 3)).toBe('😞😌😄');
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
      expect(strongestFaces([0, 3])).toBe('😢');
    });
  });
});
