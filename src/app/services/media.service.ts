import { DOCUMENT, Injectable, type Signal, inject, signal } from '@angular/core';

/**
 * What the screen and the pointer are, for the few texts and layouts that change with them: a mouse "clicks" where a
 * finger "taps", and a wide window shows some screens in columns.
 */
@Injectable({ providedIn: 'root' })
export class MediaService {
  private readonly document = inject(DOCUMENT);

  /** Whether the window is at least 960 px wide, where the screens switch to columns. */
  readonly wide = this.watch('(min-width: 960px)');

  /** Whether the main pointer is a mouse or a trackpad, rather than a finger. */
  readonly finePointer = this.watch('(pointer: fine)');

  /** Whether the page has a window of its own, as an installed app does. */
  readonly standalone = this.watch('(display-mode: standalone)');

  private watch(query: string): Signal<boolean> {
    const view = this.document.defaultView;
    const list = typeof view?.matchMedia === 'function' ? view.matchMedia(query) : undefined;
    const matches = signal(list?.matches ?? false);
    list?.addEventListener('change', event => matches.set(event.matches));
    return matches.asReadonly();
  }
}
