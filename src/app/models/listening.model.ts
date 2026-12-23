import type { FamilyId } from './genre.model';
import type { ListenedTrack, TopArtist } from './spotify-api.model';

/** What Spotify said of a person's listening: the most played of each period, and the songs they like. */
export interface SpotifyListening {
  /** The most played artists of each period, best first. */
  readonly artists: readonly (readonly TopArtist[])[];
  /** The most played songs of each period, best first. */
  readonly tracks: readonly (readonly ListenedTrack[])[];
  /** The songs they like, as Spotify lists them. */
  readonly liked: readonly ListenedTrack[];
}

/**
 * What the page understood from the artists and songs a person plays most on Spotify. It is kept in memory only, while
 * the page is open, and never leaves the browser.
 */
export interface ListeningTaste {
  /** The artists they play most, and those of the songs they play most or like, by comparable name, with how much. */
  readonly artists: ReadonlyMap<string, number>;
  /** The songs they play most or like, one entry per artist of each, as {@link trackPair} writes them. */
  readonly songs: ReadonlySet<string>;
  /** The families their listening points to, strongest first; empty when none of it is known to the page. */
  readonly families: readonly FamilyId[];
}

/** What the page read of a person's listening, for one connection to Spotify. */
export type ListeningRead =
  | { readonly connection: number; readonly status: 'loading' | 'failed' }
  | { readonly connection: number; readonly status: 'ready'; readonly taste: ListeningTaste };
