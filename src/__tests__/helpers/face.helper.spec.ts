import { describe, expect, it } from 'vitest';

import { FACE_DRAWINGS, FACE_LIGHT_HEIGHTS, MOODS } from '@constants';
import { faceGradients, paintedFace } from '@helpers';

describe('Given the drawing of a face', () => {
  it('Then the light paints its disc and its shape, with a plain color where a browser does not find it', () => {
    const { disc, layers } = paintedFace('sadness');
    const [shape, look] = FACE_DRAWINGS.sadness.layers;

    expect(disc).toBe(`url(#face-sadness-disc) ${FACE_DRAWINGS.sadness.disc[1]}`);
    expect(layers).toEqual([
      { d: shape?.d, fill: `url(#face-sadness-shape) ${FACE_DRAWINGS.sadness.shape[1]}` },
      { d: look?.d, fill: 'none', stroke: look?.color, width: look?.line },
    ]);
  });

  it('Then a layer with a color of its own keeps it', () => {
    const [rays] = FACE_DRAWINGS.joy.layers;

    expect(paintedFace('joy').layers[0]).toEqual({ d: rays?.d, fill: rays?.color });
  });

  it('Then its gradients have its light, from the top of each part to the bottom', () => {
    expect(faceGradients('peace')).toEqual([
      { id: 'face-peace-disc', light: FACE_DRAWINGS.peace.disc, heights: FACE_LIGHT_HEIGHTS.disc },
      { id: 'face-peace-shape', light: FACE_DRAWINGS.peace.shape, heights: FACE_LIGHT_HEIGHTS.shape },
    ]);
  });

  it('Then no two faces share a gradient', () => {
    const ids = MOODS.flatMap(({ id }) => faceGradients(id)).map(({ id }) => id);

    expect(new Set(ids).size).toBe(2 * MOODS.length);
  });
});
