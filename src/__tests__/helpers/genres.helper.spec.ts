import { describe, expect, it } from 'vitest';

import { choiceOfFamilies, isChoiceOf, isFamilyId, isStyleOf } from '@helpers';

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
});
