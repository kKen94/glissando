/** The two drawings of the welcome glissando: the phone one is taller, the desktop one runs across the window. */
export type HeroId = 'phone' | 'desktop';

/** The shape of one drawing, in its own SVG box. */
export interface HeroGeometry {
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
export interface HeroFace {
  readonly emoji: string;
  readonly color: string;
  /** Points equal lengths apart along each drawing's path, computed once from the path. */
  readonly at: Readonly<Record<HeroId, readonly [x: number, y: number]>>;
}

/** One drawing as the template reads it: the geometry, the gradient's id and each face with its place. */
export interface Hero {
  readonly id: HeroId;
  readonly geometry: HeroGeometry;
  readonly gradientId: string;
  readonly faces: readonly { emoji: string; color: string; order: number; transform: string }[];
}
