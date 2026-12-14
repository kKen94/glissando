import { GENRE_FAMILIES } from '@constants';
import type { FamilyChoice, FamilyId, GenreChoice, GenreStyle } from '@models';

import { isRecord, stringsOf } from './storage.helper';

/**
 * Narrows any string to a family id.
 *
 * @param value A stored value.
 * @returns Whether it is the id of one of {@link GENRE_FAMILIES}.
 */
export const isFamilyId = (value: unknown): value is FamilyId => GENRE_FAMILIES.some(family => family.id === value);

/**
 * Narrows any string to a genre of a family.
 *
 * @param family The family.
 * @param value A stored value.
 * @returns Whether it is one of the family's genres.
 */
export const isStyleOf = (family: FamilyId, value: unknown): value is GenreStyle =>
  GENRE_FAMILIES.some(candidate => candidate.id === family && candidate.styles.some(style => style === value));

/**
 * The genres of whole families, as a person picks them with "All".
 *
 * @param families The families.
 * @returns Each family taken whole.
 */
export const choiceOfFamilies = (families: readonly FamilyId[]): GenreChoice => {
  const genres: Partial<Record<FamilyId, FamilyChoice>> = {};
  for (const family of families) {
    genres[family] = 'all';
  }
  return genres;
};

/**
 * Whether a choice is exactly these families taken whole: no family more or less, and none cut to some of its genres.
 *
 * @param choice What a person picked.
 * @param families The families.
 * @returns Whether they are the same; two empty ones are.
 */
export const isChoiceOf = (choice: GenreChoice, families: readonly FamilyId[]): boolean =>
  Object.keys(choice).length === new Set(families).size && families.every(family => choice[family] === 'all');

/**
 * The genres a person picked, read back from storage: families and genres the page does not know are dropped.
 *
 * @param value A stored value.
 * @returns The choice of each family that has one.
 */
export const genresOf = (value: unknown): GenreChoice => {
  const genres: Partial<Record<FamilyId, FamilyChoice>> = {};
  if (isRecord(value)) {
    for (const family of GENRE_FAMILIES) {
      const choice = value[family.id];
      const styles = stringsOf(choice).filter(style => isStyleOf(family.id, style));
      if (choice === 'all') {
        genres[family.id] = 'all';
      } else if (styles.length > 0) {
        genres[family.id] = styles;
      }
    }
  }
  return genres;
};
