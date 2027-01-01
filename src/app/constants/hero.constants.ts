import type { HeroFace, HeroGeometry, HeroId } from '@models';

/** The phone drawing fits a 360 × 230 box; the desktop staff lines run past both edges of a 1200 × 300 box. */
export const HERO_GEOMETRIES: Readonly<Record<HeroId, HeroGeometry>> = {
  phone: {
    viewBox: '0 0 360 230',
    staff: 'M0 70H360M0 95H360M0 120H360M0 145H360M0 170H360',
    path: 'M28 194C118 198 150 132 200 106S298 46 332 36',
    strokeWidth: 12,
    faceSize: 40,
  },
  desktop: {
    viewBox: '0 0 1200 300',
    staff: 'M-3000 86H4200M-3000 118H4200M-3000 150H4200M-3000 182H4200M-3000 214H4200',
    path: 'M93 253C393 258 500 172 667 138S993 60 1107 47',
    strokeWidth: 16,
    faceSize: 68,
  },
};

/** The six faces along the glissando, from down to joy. */
export const HERO_FACES: readonly HeroFace[] = [
  { mood: 'down', at: { phone: [28, 194], desktop: [93, 253] } },
  { mood: 'sadness', at: { phone: [95.9, 181.5], desktop: [300.1, 239.8] } },
  { mood: 'nostalgia', at: { phone: [152.7, 141.6], desktop: [500.7, 187.4] } },
  { mood: 'peace', at: { phone: [209.1, 101.2], desktop: [700.4, 131] } },
  { mood: 'wonder', at: { phone: [269.5, 66.4], desktop: [903.1, 85.5] } },
  { mood: 'joy', at: { phone: [332, 36], desktop: [1107, 47] } },
];
