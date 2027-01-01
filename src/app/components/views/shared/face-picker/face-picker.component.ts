import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  afterNextRender,
  input,
  output,
  viewChildren,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { MOODS } from '@constants';

import { FaceComponent } from '../face/face.component';

/** The ten faces under a song of the playlist, to say which one it gives: it opens on the face the song shows. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'face-picker',
    role: 'group',
    'aria-labelledby': 'face-picker-title',
    '(keydown.escape)': 'closed.emit()',
  },
  imports: [FaceComponent, TranslatePipe],
  selector: 'gls-face-picker',
  template: `
    <p id="face-picker-title">{{ 'playlist.face.ask' | translate }}</p>
    <div class="faces">
      @for (mood of moods; track mood.id; let index = $index) {
        <button
          #choice
          type="button"
          class="face"
          [attr.data-automation]="'pick-' + mood.id"
          [attr.aria-pressed]="index === face()"
          [attr.data-level]="index === face() ? 2 : 0"
          [style.--face-color]="mood.color"
          (click)="picked.emit(index)"
        >
          <svg gls-face class="face-picture" [mood]="mood.id"></svg>
          <span class="face-name">{{ mood.name | translate }}</span>
        </button>
      }
    </div>
  `,
})
export class FacePickerComponent {
  /** The face the song shows, by its place in the order of the moods. */
  readonly face = input.required<number>();

  /** The face the person picked. */
  readonly picked = output<number>();

  /** The person left the faces as they were. */
  readonly closed = output();

  protected readonly moods = MOODS;
  private readonly choices = viewChildren<ElementRef<HTMLButtonElement>>('choice');

  constructor() {
    // Whoever opens the faces from the keyboard goes on from the one the song shows.
    afterNextRender(() => this.choices()[this.face()]?.nativeElement.focus({ preventScroll: true }));
  }
}
