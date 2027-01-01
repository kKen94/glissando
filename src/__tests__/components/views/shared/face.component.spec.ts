import type { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { MOODS } from '@constants';
import { paintedFace } from '@helpers';

import { FaceComponent } from '../../../../app/components/views/shared/face/face.component';
import { FaceGradientsComponent } from '../../../../app/components/views/shared/face-gradients/face-gradients.component';

/** What a component shows. */
const shown = async <T>(component: Type<T>, inputs: Readonly<Record<string, unknown>> = {}): Promise<Element> => {
  const fixture = TestBed.createComponent(component);
  Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
  await fixture.whenStable();
  return fixture.nativeElement as Element;
};

describe('Given the picture of a face', () => {
  it.each(MOODS)('Then the one of $id is its disc with its layers over it', async ({ id }) => {
    expect.assertions(4);

    const picture = await shown(FaceComponent, { mood: id });
    const { disc, layers } = paintedFace(id);

    expect(picture.getAttribute('data-mood')).toBe(id);
    expect(picture.querySelector('circle')?.getAttribute('fill')).toBe(disc);
    expect(
      [...picture.querySelectorAll('path')].map(layer =>
        ['d', 'fill', 'stroke', 'stroke-width'].map(name => layer.getAttribute(name)),
      ),
    ).toEqual(
      layers.map(({ d, fill, stroke, width }) => [d, fill, stroke ?? null, width === undefined ? null : String(width)]),
    );
    // What is around it has the name of the mood.
    expect(picture.getAttribute('aria-hidden')).toBe('true');
  });

  it('Then the gradients have the light of all the faces, each once, and nothing to read', async () => {
    expect.assertions(3);

    const gradients = await shown(FaceGradientsComponent);
    const ids = [...gradients.querySelectorAll('linearGradient')].map(({ id }) => id);
    const asked = MOODS.flatMap(({ id }) => {
      const { disc, layers } = paintedFace(id);
      return [disc, ...layers.map(({ fill }) => fill)].flatMap(paint => /^url\(#(.+)\)/.exec(paint)?.[1] ?? []);
    });

    expect(ids).toHaveLength(2 * MOODS.length);
    expect(ids.sort()).toEqual([...new Set(asked)].sort());
    expect(gradients.getAttribute('aria-hidden')).toBe('true');
  });
});
