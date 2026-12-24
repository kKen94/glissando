import { describe, expect, it } from 'vitest';

import {
  choiceOfFamilies,
  familiesFromListeningOf,
  isChoiceOf,
  isFamilyId,
  isStyleOf,
  radiosOf,
  withoutFamilies,
} from '@helpers';

describe('Given the families of genres', () => {
  it('Then a family and its genres are recognized, and a genre of another family is not', () => {
    expect(isFamilyId('rock')).toBe(true);
    expect(isFamilyId('polka')).toBe(false);
    expect(isFamilyId(3)).toBe(false);
    expect(isStyleOf('rock', 'genres.style.grunge')).toBe(true);
    expect(isStyleOf('jazz', 'genres.style.grunge')).toBe(false);
    expect(isStyleOf('rock', 7)).toBe(false);
  });

  it('Then families taken whole are a choice of "All" for each, and a choice is told apart from any other', () => {
    expect(choiceOfFamilies(['rock', 'jazz'])).toEqual({ rock: 'all', jazz: 'all' });
    expect(choiceOfFamilies([])).toEqual({});
    expect(isChoiceOf({ rock: 'all', jazz: 'all' }, ['jazz', 'rock'])).toBe(true);
    expect(isChoiceOf({ rock: 'all' }, ['rock', 'rock'])).toBe(true);
    expect(isChoiceOf({}, [])).toBe(true);
    expect(isChoiceOf({ rock: 'all', jazz: 'all' }, ['rock'])).toBe(false);
    expect(isChoiceOf({ rock: ['genres.style.grunge'] }, ['rock'])).toBe(false);
    expect(isChoiceOf({ rock: 'all' }, ['rock', 'jazz'])).toBe(false);
  });

  it('Then a choice without some families keeps each other family as it was picked', () => {
    const choice = { rock: 'all', jazz: ['genres.style.bebop'], pop: 'all' } as const;

    expect(withoutFamilies(choice, ['rock', 'metal'])).toEqual({ jazz: ['genres.style.bebop'], pop: 'all' });
    expect(withoutFamilies(choice, [])).toEqual(choice);
    expect(choice).toEqual({ rock: 'all', jazz: ['genres.style.bebop'], pop: 'all' });
  });

  it('Then the families the listening picked are read back once each, and only known ones still taken whole', () => {
    expect(
      familiesFromListeningOf(['pop', 'rock', 'rock', 'jazz', 'polka', 3], {
        rock: 'all',
        pop: 'all',
        jazz: ['genres.style.bebop'],
      }),
    ).toEqual(['pop', 'rock']);
    expect(familiesFromListeningOf('rock', { rock: 'all' })).toEqual([]);
  });
});

describe('Given the genres picked by hand', () => {
  it('Then each genre asks for the tags that name it, and a family taken whole asks for nothing', () => {
    expect(
      radiosOf({
        songwriters: ['genres.style.italianSongwriters'],
        jazz: 'all',
        rock: ['genres.style.grunge'],
      }),
    ).toEqual([
      { tags: ['grunge'], family: 'rock', style: 'grunge' },
      { tags: ["canzone d'autore"], family: 'songwriters', style: 'italianSongwriters' },
    ]);
  });

  it('Then a genre no tag names asks for nothing, and no genre asks for nothing', () => {
    expect(radiosOf({ rock: ['genres.style.gone'] })).toEqual([]);
    expect(radiosOf({})).toEqual([]);
  });
});
