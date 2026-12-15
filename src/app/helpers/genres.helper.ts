import { FAMILY_TAGS, GENRE_FAMILIES, STYLE_KEY_PREFIX, STYLE_TAGS } from '@constants';
import type { FamilyChoice, FamilyId, GenreChoice, GenreRadio, GenreStyle } from '@models';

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
 * A choice without some of its families: the others keep their own choice.
 *
 * @param choice What a person picked.
 * @param families The families to leave out.
 * @returns The rest of the choice.
 */
export const withoutFamilies = (choice: GenreChoice, families: readonly FamilyId[]): GenreChoice => {
  const genres = { ...choice };
  for (const family of families) {
    delete genres[family];
  }
  return genres;
};

/**
 * The families the listening picked, read back from storage: each once, and only the families the page knows that are
 * still taken whole, as the listening picks them.
 *
 * @param value A stored value.
 * @param genres The genres stored with it.
 * @returns The families.
 */
export const familiesFromListeningOf = (value: unknown, genres: GenreChoice): FamilyId[] =>
  [...new Set(stringsOf(value))].filter((family): family is FamilyId => isFamilyId(family) && genres[family] === 'all');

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

/**
 * The radios of the genres a person picked: a family picked whole has the radio of the family, a genre the radio of
 * its tags.
 *
 * @param genres The genres picked.
 * @returns The radios, in the order of the families.
 */
export const radiosOf = (genres: GenreChoice): GenreRadio[] =>
  GENRE_FAMILIES.flatMap((family): GenreRadio[] => {
    const choice = genres[family.id];
    if (choice === undefined) {
      return [];
    }
    if (choice === 'all') {
      return [{ tags: [FAMILY_TAGS[family.id]], family: family.id, style: null }];
    }
    // A genre no tag names, such as one a newer page dropped, has no radio.
    return choice.flatMap(style => {
      const tags = STYLE_TAGS[style];
      return tags === undefined ? [] : [{ tags, family: family.id, style: style.slice(STYLE_KEY_PREFIX.length) }];
    });
  });
