import type { AboutItem } from './about-item.model';

/** A step of how the page works, with the face shown beside it and the color around the face. */
export interface AboutStep extends AboutItem {
  readonly emoji: string;
  readonly color: string;
}
