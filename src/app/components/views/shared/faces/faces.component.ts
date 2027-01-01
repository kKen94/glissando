import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { LEVEL_NAMES, MOODS, TOP_LEVEL } from '@constants';
import type { MoodLevels } from '@models';

import { FaceComponent } from '../face/face.component';

/** The ten faces: a tap raises a face by one level, and after the top it goes back to none. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FaceComponent, TranslatePipe],
  selector: 'gls-faces',
  template: `
    <div class="faces">
      @for (mood of moods; track mood.id; let index = $index) {
        <button
          type="button"
          class="face"
          [attr.data-automation]="'face-' + mood.id"
          [attr.data-level]="levels()[index]"
          [class.pop]="popped() === index"
          [style.--face-color]="mood.color"
          [attr.aria-label]="(mood.name | translate) + ': ' + (levelNames[levels()[index] ?? 0] | translate)"
          (click)="step(index)"
          (animationend)="popped.set(undefined)"
        >
          <svg gls-face class="face-picture" [mood]="mood.id"></svg>
          <span class="face-name" aria-hidden="true">{{ mood.name | translate }}</span>
          <span class="face-level" aria-hidden="true">
            @for (dot of dots; track dot) {
              <i [class.on]="dot <= (levels()[index] ?? 0)"></i>
            }
          </span>
        </button>
      }
    </div>
  `,
})
export class FacesComponent {
  /** The level of each face, in the order of the moods. */
  readonly levels = input.required<MoodLevels>();

  /** A face was tapped: its index in the order of the moods. */
  readonly stepped = output<number>();

  protected readonly moods = MOODS;
  protected readonly levelNames = LEVEL_NAMES;
  protected readonly dots = Array.from({ length: TOP_LEVEL }, (_, index) => index + 1);
  protected readonly popped = signal<number | undefined>(undefined);

  protected step(index: number): void {
    this.popped.set(index);
    this.stepped.emit(index);
  }
}
