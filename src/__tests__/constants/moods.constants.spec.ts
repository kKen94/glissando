import { describe, expect, it } from 'vitest';

import { FACE_DRAWINGS, MOODS, MOOD_COLORS } from '@constants';

describe('Given the moods', () => {
  it('Then there are ten faces, each with its own emoji and color', () => {
    expect(MOODS).toHaveLength(10);
    expect(new Set(MOODS.map(mood => mood.emoji)).size).toBe(10);
    expect(new Set(MOODS.map(mood => mood.color)).size).toBe(10);
  });

  it('Then each has its color, and its drawing with one shape that the light paints', () => {
    const ids = MOODS.map(mood => mood.id);

    expect(Object.keys(MOOD_COLORS)).toEqual(ids);
    expect(Object.keys(FACE_DRAWINGS)).toEqual(ids);
    for (const { layers } of Object.values(FACE_DRAWINGS)) {
      expect(layers.filter(layer => layer.color === undefined)).toHaveLength(1);
      // A line with no color would take the light too, which falls on the shape.
      expect(layers.filter(layer => layer.color === undefined && layer.line !== undefined)).toEqual([]);
    }
  });
});
