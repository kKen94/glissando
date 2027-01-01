import { HERO_FACES, HERO_GEOMETRIES, MOOD_COLORS } from '@constants';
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
  gradientId: `glissando-${id}`,
  faces: HERO_FACES.map(({ mood, at }, order) => ({
    mood,
    color: MOOD_COLORS[mood],
    order,
    transform: `translate(${at[id].join(' ')})`,
  })),
});
