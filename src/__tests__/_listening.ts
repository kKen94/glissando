import { type Provider, signal } from '@angular/core';
import { type Mock, vi } from 'vitest';

import type { ListeningState, ListeningTaste } from '@models';
import { ListeningService } from '@services';

/**
 * The reading of the person's listening as a screen sees it, set by the test: off until the test says otherwise. A
 * screen that waits for the reading waits until the test ends it.
 */
export class FakeListening {
  readonly state = signal<ListeningState>('off');
  readonly taste = signal<ListeningTaste | undefined>(undefined);
  readonly retry: Mock<() => Promise<void>> = vi.fn(() => Promise.resolve());
  readonly clear: Mock<() => void> = vi.fn();
  private reading = Promise.resolve();
  private end = (): void => undefined;

  readonly ensure: Mock<() => Promise<void>> = vi.fn(() => this.reading);

  /**
   * Starts a reading that ends when the test calls {@link ready} or {@link fail}.
   *
   * @returns The fake, to keep it in one line.
   */
  loading(): this {
    this.state.set('loading');
    this.reading = new Promise(resolve => {
      this.end = resolve;
    });
    return this;
  }

  /**
   * Ends the reading well, with what the page understood.
   *
   * @param taste What to change in a taste that knows nothing.
   * @returns The fake, to keep it in one line.
   */
  ready(taste: Partial<ListeningTaste> = {}): this {
    this.state.set('ready');
    this.taste.set({ songs: new Set(), artists: new Set(), families: [], ...taste });
    this.end();
    return this;
  }

  /**
   * Ends the reading badly.
   *
   * @returns The fake, to keep it in one line.
   */
  fail(): this {
    this.state.set('failed');
    this.taste.set(undefined);
    this.end();
    return this;
  }
}

/**
 * Puts a fake reading in place of the real one.
 *
 * @param fake The fake.
 * @returns The provider.
 */
export const provideListening = (fake: FakeListening): Provider => ({ provide: ListeningService, useValue: fake });
