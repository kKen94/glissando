import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { MOODS, STORAGE_KEYS } from '@constants';
import { FeedbackService } from '@services';

import { clearStorage } from '../_dom';

describe('Given what a person says of the songs', () => {
  afterEach(() => {
    clearStorage();
  });

  it('Then a like is taken back with a second tap, and both are remembered', () => {
    const feedback = TestBed.inject(FeedbackService);

    expect(feedback.toggleLike('a')).toBe(true);
    expect(feedback.liked().has('a')).toBe(true);
    expect(feedback.toggleLike('a')).toBe(false);
    expect(feedback.liked().has('a')).toBe(false);
    feedback.toggleLike('b');
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.feedback) ?? '{}')).toEqual({
      liked: ['b'],
      changed: [],
      faces: {},
    });
  });

  it('Then a song changed is not liked anymore, and its undo brings it back to the lists', () => {
    const feedback = TestBed.inject(FeedbackService);

    feedback.toggleLike('a');
    expect(feedback.change('a')).toBe(true);
    expect(feedback.change('a')).toBe(false);

    expect(feedback.liked().has('a')).toBe(false);
    expect([...feedback.changed()]).toEqual(['a']);
    feedback.unchange('a', false);
    expect(feedback.changed().size).toBe(0);
    expect(feedback.liked().has('a')).toBe(false);
  });

  it('Then the undo of a change gives back the like the song had', () => {
    const feedback = TestBed.inject(FeedbackService);
    feedback.toggleLike('a');
    feedback.toggleLike('b');

    feedback.unchange('a', feedback.change('a'));

    expect([...feedback.liked()].sort()).toEqual(['a', 'b']);
    expect(feedback.changed().size).toBe(0);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.feedback) ?? '{}')).toEqual({
      liked: ['b', 'a'],
      changed: [],
      faces: {},
    });
  });

  it('Then a face corrected is remembered, says the face it takes the place of, and can be taken back', () => {
    const feedback = TestBed.inject(FeedbackService);
    const [sadness, peace] = ['sadness', 'peace'].map(id => MOODS.findIndex(mood => mood.id === id)) as [
      number,
      number,
    ];

    expect(feedback.correct('a', sadness)).toBeUndefined();
    expect(feedback.correct('b', sadness)).toBeUndefined();
    expect(feedback.correct('a', peace)).toBe(sadness);
    expect([...feedback.faces()].sort()).toEqual([
      ['a', peace],
      ['b', sadness],
    ]);
    expect(feedback.correct('b', undefined)).toBe(sadness);

    TestBed.resetTestingModule();
    expect([...TestBed.inject(FeedbackService).faces()]).toEqual([['a', peace]]);
  });

  it('Then the feedback of an earlier visit is read back, and a broken one is ignored', () => {
    // As it was kept before the faces could be corrected.
    localStorage.setItem(STORAGE_KEYS.feedback, JSON.stringify({ liked: ['a', 2], changed: 'x' }));

    const feedback = TestBed.inject(FeedbackService);
    expect([[...feedback.liked()], feedback.faces().size]).toEqual([['a'], 0]);
    TestBed.resetTestingModule();
    localStorage.setItem(STORAGE_KEYS.feedback, '"nonsense"');
    expect(TestBed.inject(FeedbackService).liked().size).toBe(0);
  });
});
