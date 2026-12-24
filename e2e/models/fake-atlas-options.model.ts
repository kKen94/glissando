import type { AddedSongs } from './added-songs.model';

/** What a test asks of the invented atlas: sixty artists of loud songs and no other, unless it says otherwise. */
export interface FakeAtlasOptions {
  /** How many artists of loud songs it has. */
  readonly loud?: number;
  /** The songs by other artists. */
  readonly added?: readonly AddedSongs[];
}
