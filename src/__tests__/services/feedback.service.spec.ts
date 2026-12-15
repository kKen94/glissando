import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { STORAGE_KEYS } from '@constants';
import { FeedbackService } from '@services';

import { clearStorage } from '../_dom';

describe('Given the 👍 and 👎 of a person', () => {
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
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.feedback) ?? '{}')).toEqual({ liked: ['b'], changed: [] });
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
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.feedback) ?? '{}')).toEqual({ liked: ['b', 'a'], changed: [] });
  });

  it('Then the feedback of an earlier visit is read back, and a broken one is ignored', () => {
    localStorage.setItem(STORAGE_KEYS.feedback, JSON.stringify({ liked: ['a', 2], changed: 'x' }));

    expect([...TestBed.inject(FeedbackService).liked()]).toEqual(['a']);
    TestBed.resetTestingModule();
    localStorage.setItem(STORAGE_KEYS.feedback, '"nonsense"');
    expect(TestBed.inject(FeedbackService).liked().size).toBe(0);
  });
});
