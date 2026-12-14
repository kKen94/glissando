import { Injectable, signal } from '@angular/core';

/** A short message at the bottom of the screen, with an undo when the action it reports can be taken back. */
export interface Toast {
  /** The message, as a translation key. */
  readonly text: string;
  readonly params?: Readonly<Record<string, string | number>>;
  readonly undo?: () => void;
}

/** How long a message stays: longer when it offers an undo, so there is time to reach the button. */
const DURATION_MS = { plain: 2_600, undoable: 5_000 } as const;

/** The one message on screen: a new one replaces the one before. */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly shown = signal<Toast | undefined>(undefined);
  private timer: ReturnType<typeof setTimeout> | undefined;

  /** The message on screen, if any. */
  readonly current = this.shown.asReadonly();

  /**
   * Shows a message, then hides it after a while.
   *
   * @param toast The message.
   */
  show(toast: Toast): void {
    clearTimeout(this.timer);
    this.shown.set(toast);
    this.timer = setTimeout(() => this.dismiss(), toast.undo ? DURATION_MS.undoable : DURATION_MS.plain);
  }

  /** Hides the message now. */
  dismiss(): void {
    clearTimeout(this.timer);
    this.shown.set(undefined);
  }
}
