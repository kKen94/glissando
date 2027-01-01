import type { AboutItem } from './about-item.model';
import type { MoodId } from './mood-id.type';

/** A step of how the page works, with the face shown beside it. */
export interface AboutStep extends AboutItem {
  readonly mood: MoodId;
}
