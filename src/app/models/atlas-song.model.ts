import type { Decade } from './decade.type';
import type { FamilyId } from './genre.model';
import type { Lyrics } from './lyrics.type';
import type { MoodLevels } from './mood-levels.type';

/** A song of the atlas: who it is, the mood of each face, and what a person can prefer it for. */
export interface AtlasSong {
  readonly title: string;
  readonly artist: string;
  /** One level per face, in the order of MOODS. */
  readonly moods: MoodLevels;
  readonly families: readonly FamilyId[];
  /** The decade it came out in; null before the 1960s, the first decade a person can pick. */
  readonly decade: Decade | null;
  /** The language of the lyrics; `none` for instrumental music, null for a language a person cannot pick. */
  readonly lyrics: Lyrics | null;
}
