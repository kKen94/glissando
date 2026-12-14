/** The two drawings of the welcome glissando: the phone one is taller, the desktop one runs across the window. */
export type HeroId = 'phone' | 'desktop';

/** The shape of one drawing, in its own SVG box. */
interface HeroGeometry {
  readonly viewBox: string;
  /** The five staff lines, as one SVG path. */
  readonly staff: string;
  /** The glissando, as one SVG path. */
  readonly path: string;
  readonly strokeWidth: number;
  readonly faceRadius: number;
  readonly faceFontSize: number;
}

/** A face on the glissando: its emoji, the color of its mood, and its place in each drawing. */
interface HeroFace {
  readonly emoji: string;
  readonly color: string;
  /** Points equal lengths apart along each drawing's path, computed once from the path. */
  readonly at: Readonly<Record<HeroId, readonly [x: number, y: number]>>;
}

const staffLines = (from: number, to: number, ys: readonly number[]): string =>
  ys.map(y => `M${from} ${y}H${to}`).join('');

/** The phone drawing fits a 360 × 230 box; the desktop staff lines run past both edges of a 1200 × 300 box. */
export const HERO_GEOMETRIES: Readonly<Record<HeroId, HeroGeometry>> = {
  phone: {
    viewBox: '0 0 360 230',
    staff: staffLines(0, 360, [70, 95, 120, 145, 170]),
    path: 'M28 194C118 198 150 132 200 106S298 46 332 36',
    strokeWidth: 12,
    faceRadius: 20,
    faceFontSize: 21,
  },
  desktop: {
    viewBox: '0 0 1200 300',
    staff: staffLines(-3000, 4200, [86, 118, 150, 182, 214]),
    path: 'M93 253C393 258 500 172 667 138S993 60 1107 47',
    strokeWidth: 16,
    faceRadius: 34,
    faceFontSize: 36,
  },
};

/** The six faces along the glissando, from down to joy, with the colors of the mood scale. */
export const HERO_FACES: readonly HeroFace[] = [
  { emoji: '😞', color: '#7d8aa3', at: { phone: [28, 194], desktop: [93, 253] } },
  { emoji: '😢', color: '#3d7be0', at: { phone: [95.9, 181.5], desktop: [300.1, 239.8] } },
  { emoji: '🥹', color: '#d9973a', at: { phone: [152.7, 141.6], desktop: [500.7, 187.4] } },
  { emoji: '😌', color: '#35b59a', at: { phone: [209.1, 101.2], desktop: [700.4, 131] } },
  { emoji: '🤩', color: '#19b4e6', at: { phone: [269.5, 66.4], desktop: [903.1, 85.5] } },
  { emoji: '😄', color: '#f2bd12', at: { phone: [332, 36], desktop: [1107, 47] } },
];
