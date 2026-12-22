import { describe, expect, it } from 'vitest';

import { MOODS, NEUTRAL_COLOR, NO_MOODS } from '@constants';
import { hasMood, moodColor, shownFace, songFace, strongestFaces } from '@helpers';

const levels = (picked: Readonly<Record<string, number>>): number[] => MOODS.map(mood => picked[mood.id] ?? 0);

describe('Given the levels of a mood', () => {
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

  describe('When a song of the playlist shows its face', () => {
    it('Then it shows its own strongest face, not the face of its stop', () => {
      expect(songFace(levels({ sadness: 3, nostalgia: 2 }), levels({ peace: 3 }))).toBe('😢');
      expect(songFace(levels({ down: 1, joy: 2 }), levels({ down: 3 }))).toBe('😄');
    });

    it('Then a tie goes to the face its stop is most about, then to the face earlier in the scale', () => {
      const torn = levels({ sadness: 3, nostalgia: 3 });

      expect(songFace(torn, levels({ sadness: 1, nostalgia: 2 }))).toBe('🥹');
      expect(songFace(torn, levels({ sadness: 2.5 }))).toBe('😢');
      expect(songFace(torn, NO_MOODS)).toBe('😢');
    });

    it('Then a song without any face shows the face its stop is most about', () => {
      expect(songFace(NO_MOODS, levels({ joy: 1.5, peace: 0.5 }))).toBe('😄');
      expect(songFace([], [])).toBe('😞');
    });

    it('Then its place among the faces is the one the planner counts', () => {
      const torn = levels({ sadness: 2, nostalgia: 2 });

      expect(MOODS[shownFace(torn, levels({ nostalgia: 2 }))]?.id).toBe('nostalgia');
      expect(MOODS[shownFace(torn, levels({ sadness: 2 }))]?.id).toBe('sadness');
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
