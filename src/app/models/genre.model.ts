/** The id of a family of genres, such as `rock`; `GENRE_FAMILIES` lists them with their genres. */
export type FamilyId =
  | 'pop'
  | 'rock'
  | 'hiphop'
  | 'electronic'
  | 'soul'
  | 'songwriters'
  | 'jazz'
  | 'classical'
  | 'metal'
  | 'latin'
  | 'reggae'
  | 'blues'
  | 'soundtracks';

/** One exact genre, as its translation key; `isStyleOf` narrows a stored value to a genre of a family. */
export type GenreStyle = `genres.style.${string}`;

/** A family of genres: its id, its name as a translation key, and its exact genres. */
export interface GenreFamily {
  readonly id: FamilyId;
  readonly name: string;
  readonly styles: readonly GenreStyle[];
}

/** What a person picked in one family: all of it, or some of its genres. */
export type FamilyChoice = 'all' | readonly GenreStyle[];

/** What a person picked, by family; a family left out was not picked. */
export type GenreChoice = Readonly<Partial<Record<FamilyId, FamilyChoice>>>;
