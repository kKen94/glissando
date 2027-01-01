import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { FACE_MARK } from '@constants';
import type { Toast } from '@models';
import { LanguageService, ToastService } from '@services';

import { FaceComponent } from '../face/face.component';

/** The message at the bottom of the screen, read aloud by screen readers when it appears. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FaceComponent, TranslatePipe],
  selector: 'gls-toast',
  styleUrl: './toast.component.scss',
  template: `
    <div class="toast-region" role="status" aria-live="polite">
      @if (toasts.current(); as toast) {
        <div class="toast" data-automation="toast">
          <span
            >{{ wordsOf(toast)[0] }}
            @if (toast.face; as face) {
              <svg gls-face [mood]="face.id"></svg><span class="visually-hidden">{{ face.name | translate }}</span
              >{{ wordsOf(toast)[1] }}
            }
          </span>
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
  private readonly language = inject(LanguageService);

  /** The message in the page's language, cut in two where a face goes: the template has the space before it. */
  protected wordsOf({ text }: Toast): readonly string[] {
    // Read here so the message is written again in a new language.
    this.language.current();
    return this.language.text(text, { face: FACE_MARK }).split(` ${FACE_MARK}`);
  }

  protected undo(): void {
    const toast = this.toasts.current();
    this.toasts.dismiss();
    toast?.undo?.();
  }
}
