import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ToastService } from '@services';

describe('Given the messages at the bottom of the screen', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('Then a message stays a moment, and one with an undo stays longer', () => {
    const toasts = TestBed.inject(ToastService);

    toasts.show({ text: 'a' });
    vi.advanceTimersByTime(2_599);
    expect(toasts.current()?.text).toBe('a');
    vi.advanceTimersByTime(1);
    expect(toasts.current()).toBeUndefined();

    toasts.show({ text: 'b', undo: () => undefined });
    vi.advanceTimersByTime(4_999);
    expect(toasts.current()?.text).toBe('b');
    vi.advanceTimersByTime(1);
    expect(toasts.current()).toBeUndefined();
  });

  it('Then a new message replaces the one on screen, with its own time', () => {
    const toasts = TestBed.inject(ToastService);

    toasts.show({ text: 'a' });
    vi.advanceTimersByTime(2_000);
    toasts.show({ text: 'b' });
    vi.advanceTimersByTime(2_000);

    expect(toasts.current()?.text).toBe('b');
    toasts.dismiss();
    expect(toasts.current()).toBeUndefined();
  });
});
