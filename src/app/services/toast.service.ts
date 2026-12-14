import { Injectable, signal } from '@angular/core';

import { TOAST_DURATION_MS } from '@constants';
import type { Toast } from '@models';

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
    this.timer = setTimeout(() => this.dismiss(), toast.undo ? TOAST_DURATION_MS.undoable : TOAST_DURATION_MS.plain);
  }

  /** Hides the message now. */
  dismiss(): void {
    clearTimeout(this.timer);
    this.shown.set(undefined);
  }
}
