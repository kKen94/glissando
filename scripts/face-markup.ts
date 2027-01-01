/**
 * The faces of the page inside the drawings of `docs/images`, so that a face is drawn once, in `FACE_DRAWINGS`. A drawing
 * says where a face goes with `<g data-mood="joy" transform="…">`, and what is in that group comes from here.
 */
import { MOODS } from '@constants';
import { faceGradients, paintedFace } from '@helpers';
import type { FaceGradient, MoodId, PaintedLayer } from '@models';

/** A gradient of a face. */
const gradientMarkup = ({ heights: [top, bottom], id, light: [first, last] }: FaceGradient): string =>
  `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${top}" y2="${bottom}">` +
  `<stop offset="0" stop-color="${first}"/><stop offset="1" stop-color="${last}"/></linearGradient>`;

/** One layer of a face. */
const layerMarkup = ({ d, fill, stroke, width }: PaintedLayer): string =>
  `<path d="${d}" fill="${fill}"${stroke === undefined ? '' : ` stroke="${stroke}" stroke-width="${width}"`}/>`;

/** What the page draws for a face, with the gradients it needs: a picture has no page around it to take them from. */
const faceMarkup = (mood: MoodId): string => {
  const { disc, layers } = paintedFace(mood);
  return [
    ...faceGradients(mood).map(gradientMarkup),
    `<circle cx="50" cy="50" r="50" fill="${disc}"/>`,
    ...layers.map(layerMarkup),
  ].join('');
};

/**
 * Puts the faces of the page in a drawing.
 *
 * @param drawing The drawing, with a group for each face.
 * @returns The drawing, with each face as the page draws it now.
 */
export const withFaces = (drawing: string): string =>
  drawing.replace(/(<g data-mood="(\w+)"[^>]*>).*?(?=<\/g>)/gs, (group, open: string, name: string) => {
    const mood = MOODS.find(({ id }) => id === name);
    if (mood === undefined) {
      throw new Error(`A drawing asks for a face that is not there: ${group}`);
    }
    return open + faceMarkup(mood.id);
  });
