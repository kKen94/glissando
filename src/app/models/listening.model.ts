import type { FamilyId } from './genre.model';

/**
 * What the page understood from the artists and songs a person plays most on Spotify. It is kept in memory only, while
 * the page is open, and never leaves the browser.
 */
export interface ListeningTaste {
  /** The comparable names of the artists they play most, and of the artists of the songs they play most. */
  readonly artists: ReadonlySet<string>;
  /** The keys of the songs of the atlas among the ones they play most. */
  readonly songs: ReadonlySet<string>;
  /** The families their listening points to, strongest first; empty when none of it is known to the page. */
  readonly families: readonly FamilyId[];
}

/** What the page read of a person's listening, for one connection to Spotify. */
export type ListeningRead =
  | { readonly connection: number; readonly status: 'loading' | 'failed' }
  | { readonly connection: number; readonly status: 'ready'; readonly taste: ListeningTaste };
