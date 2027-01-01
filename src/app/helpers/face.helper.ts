import { FACE_DRAWINGS, FACE_LIGHT_HEIGHTS } from '@constants';
import type { FaceGradient, FacePart, MoodId, PaintedFace } from '@models';

/** The id of the gradient of a part of a face. */
const gradientId = (mood: MoodId, part: FacePart): string => `face-${mood}-${part}`;

/** The gradient of a part of a face, and the plain color that takes its place where a browser does not find it. */
const lightOf = (mood: MoodId, part: FacePart): string =>
  `url(#${gradientId(mood, part)}) ${FACE_DRAWINGS[mood][part][1]}`;

/**
 * The gradients that {@link paintedFace} refers to, for the page to define once.
 *
 * @param mood The face, by its mood.
 * @returns The one of its disc and the one of its shape.
 */
export const faceGradients = (mood: MoodId): readonly FaceGradient[] =>
  (['disc', 'shape'] as const).map(part => ({
    id: gradientId(mood, part),
    light: FACE_DRAWINGS[mood][part],
    heights: FACE_LIGHT_HEIGHTS[part],
  }));

/**
 * A face as SVG paints it.
 *
 * @param mood The face, by its mood.
 * @returns What fills its disc, and its layers, the first below the others.
 */
export const paintedFace = (mood: MoodId): PaintedFace => ({
  disc: lightOf(mood, 'disc'),
  layers: FACE_DRAWINGS[mood].layers.map(({ d, color = lightOf(mood, 'shape'), line }) =>
    line === undefined ? { d, fill: color } : { d, fill: 'none', stroke: color, width: line },
  ),
});
