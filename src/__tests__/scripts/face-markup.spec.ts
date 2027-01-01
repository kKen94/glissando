import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { MOODS } from '@constants';
import { faceGradients, paintedFace } from '@helpers';

import { withFaces } from '../../../scripts/face-markup';
import { ROOT_DIR } from '../_paths';

describe('Given the faces in the drawings of the README', () => {
  it.each(['hero-dark', 'hero-light', 'preview'])('Then %s shows them as the page draws them now', name => {
    const drawing = readFileSync(resolve(ROOT_DIR, 'docs/images', `${name}.svg`), 'utf8');

    expect(drawing.match(/<g data-mood="\w+"/g)).toHaveLength(6);
    // Left behind by a change to a face? `npm run pictures` puts it right.
    expect(withFaces(drawing)).toBe(drawing);
  });

  it('Then a group gets the face of its mood, in place of what it holds', () => {
    const [{ id }] = MOODS;
    const drawing = withFaces(
      `<svg><g data-mood="${id}" transform="scale(2)"><path d="M0 0"/></g><path d="M1 1"/></svg>`,
    );

    expect(drawing).toContain(`<g data-mood="${id}" transform="scale(2)"><linearGradient `);
    expect(drawing).toContain(`<circle cx="50" cy="50" r="50" fill="${paintedFace(id).disc}"/>`);
    // A picture has no page around it: it needs the gradients of its faces inside.
    expect(faceGradients(id).filter(gradient => drawing.includes(`id="${gradient.id}"`))).toHaveLength(2);
    expect(drawing).not.toContain('M0 0');
    expect(drawing).toContain('</g><path d="M1 1"/></svg>');
  });

  it('Then a mood that is not there stops the script', () => {
    expect(() => withFaces('<g data-mood="boredom"></g>')).toThrow('boredom');
  });
});
