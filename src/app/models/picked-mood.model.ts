import type { MoodId } from './mood-id.type';

/** A face the person picked, and how much of it. */
export interface PickedMood {
  readonly id: MoodId;
  readonly emoji: string;
  /** The name of the mood, as a translation key. */
  readonly name: string;
  readonly level: number;
  /** The name of the level, as a translation key. */
  readonly levelName: string;
}
