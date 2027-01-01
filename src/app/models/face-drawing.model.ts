/** The parts of a face that the light falls on. */
export type FacePart = 'disc' | 'shape';

/** The light on a part of a face: its color at the top and its color at the bottom. */
type FaceLight = readonly [top: string, bottom: string];

/** One layer of a face: shapes filled with a color, or lines with round ends. */
interface FaceLayer {
  /** The shapes, as one SVG path in the box of the face, which is 100 by 100. */
  readonly d: string;
  /** Its color. The shape of the mood has none: the light paints it. */
  readonly color?: string;
  /** How wide the lines are; shapes that are filled have none. */
  readonly line?: number;
}

/** The drawing of a face: a pale disc, as wide as the box, and on it the shape of the mood with eyes and a mouth. */
export interface FaceDrawing extends Readonly<Record<FacePart, FaceLight>> {
  /** The first below the others. */
  readonly layers: readonly FaceLayer[];
}

/** One layer of a face as SVG paints it. */
export interface PaintedLayer {
  readonly d: string;
  readonly fill: string;
  readonly stroke?: string;
  readonly width?: number;
}

/** A face as SVG paints it: what fills its disc, and the layers over it. */
export interface PaintedFace {
  readonly disc: string;
  readonly layers: readonly PaintedLayer[];
}

/** The gradient that paints a part of a face: its light, between two heights of the box. */
export interface FaceGradient {
  readonly id: string;
  readonly light: FaceLight;
  readonly heights: readonly [top: number, bottom: number];
}
