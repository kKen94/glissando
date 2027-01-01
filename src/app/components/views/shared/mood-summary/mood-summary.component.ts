import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { pickedMoods } from '@helpers';
import type { MoodLevels } from '@models';
import { LanguageService } from '@services';

import { FaceComponent } from '../face/face.component';

/** The faces picked, each with its name and how much of it: "sadness: a lot · peace: a little". */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FaceComponent, TranslatePipe],
  selector: 'gls-mood-summary',
  styleUrl: './mood-summary.component.scss',
  template: `
    @for (mood of moods(); track mood.id; let last = $last) {
      <span class="picked-mood"
        ><svg gls-face [mood]="mood.id"></svg>{{ mood.name | translate }}{{ language.colon()
        }}{{ mood.levelName | translate }}{{ last ? '' : ' ·' }}</span
      >&ngsp;
    } @empty {
      {{ 'mood.pick' | translate }}
    }
  `,
})
export class MoodSummaryComponent {
  /** The level of each face, in the order of the moods. */
  readonly levels = input.required<MoodLevels>();

  protected readonly language = inject(LanguageService);
  protected readonly moods = computed(() => pickedMoods(this.levels()));
}
