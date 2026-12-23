import type { Decade } from './decade.type';
import type { FamilyId } from './genre.model';
import type { Lyrics } from './lyrics.type';
import type { MoodLevels } from './mood-levels.type';

/**
 * A song a playlist can take: who it is, the mood of each face, and what a person can prefer it for. It comes from the
 * atlas, or from the open sources while the playlist is made: then its mood comes from the sound alone.
 */
export interface AtlasSong {
  readonly title: string;
  readonly artist: string;
  /** The artist's MusicBrainz id; '' when unknown. */
  readonly artistId: string;
  /** Its international code, which finds it on Spotify; '' when unknown. */
  readonly isrc: string;
  /** One level per face, in the order of MOODS, from 0 to 3 and possibly between two levels. */
  readonly moods: MoodLevels;
  /** From calm to excited, from 0 to 1, as its sound measures. */
  readonly energy: number;
  /** How sure its mood is, from 0 to 1: a mood from the sound alone is the least sure. */
  readonly confidence: number;
  /**
   * How many people listen to it, next to the other songs in its language: from 0, the least known, to 1; in the middle
   * for a song nobody counted, as one found live.
   */
  readonly heard: number;
  /** Whether a reader estimated what listeners feel with it: false when its mood comes from the sound alone. */
  readonly read: boolean;
  /** Whether listeners feel it as sad (SAD_SONGS): such a song never takes a calm or joyful stop. */
  readonly sad: boolean;
  readonly families: readonly FamilyId[];
  /** Its genres, as the last part of their translation key, such as `classicRock`. */
  readonly styles: readonly string[];
  /** The decade it came out in; null before the 1960s, the first decade a person can pick. */
  readonly decade: Decade | null;
  /** The language of the lyrics; `none` for instrumental music, null for a language a person cannot pick. */
  readonly lyrics: Lyrics | null;
  /** Where it was found: the atlas, or the open sources while the playlist was made. */
  readonly origin: 'atlas' | 'live';
}
