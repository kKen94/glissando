import { HERO_FACES, HERO_GEOMETRIES } from '@constants';
import type { Hero, HeroId } from '@models';

/**
 * One drawing of the welcome glissando, as the template reads it.
 *
 * @param id The drawing: the phone one or the desktop one.
 * @returns Its geometry, the id of its gradient and each face with its place.
 */
export const toHero = (id: HeroId): Hero => ({
  id,
  geometry: HERO_GEOMETRIES[id],
  // The stroke refers to the gradient by URL. With <base href> some browsers resolve `url(#…)` against the base URL,
  // which is this screen's own URL only because the welcome screen is the root route: keep the drawing there.
  gradientId: `glissando-${id}`,
  faces: HERO_FACES.map(({ emoji, color, at }, order) => ({
    emoji,
    color,
    order,
    transform: `translate(${at[id].join(' ')})`,
  })),
});
