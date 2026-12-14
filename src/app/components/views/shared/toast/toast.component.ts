import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { ToastService } from '@services';

/** The message at the bottom of the screen, read aloud by screen readers when it appears. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  selector: 'gls-toast',
  template: `
    <div class="toast-region" role="status" aria-live="polite">
      @if (toasts.current(); as toast) {
        <div class="toast" data-automation="toast">
          <span>{{ toast.text | translate: toast.params }}</span>
          @if (toast.undo) {
            <button type="button" data-automation="toast-undo" (click)="undo()">
              {{ 'playlist.undo' | translate }}
            </button>
          }
        </div>
      }
    </div>
  `,
})
export class ToastComponent {
  protected readonly toasts = inject(ToastService);

  protected undo(): void {
    const toast = this.toasts.current();
    this.toasts.dismiss();
    toast?.undo?.();
  }
}
