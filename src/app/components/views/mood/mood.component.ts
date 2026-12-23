import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { DOWN_FACE, HELPLINES_URLS, LEVEL_NAMES, MOODS, SCREENS, TOP_LEVEL } from '@constants';
import { hasMood } from '@helpers';
import type { MoodLevels, MoodStep } from '@models';
import { AtlasService, JourneyService, LanguageService, MediaService, PlaylistService } from '@services';

import { FacesComponent } from '../shared/faces/faces.component';

/** How the person feels, or how they want to feel at the end: the same faces, for the start and for the arrival. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'screen' },
  imports: [FacesComponent, TranslatePipe],
  selector: 'gls-mood',
  templateUrl: './mood.component.html',
})
export class MoodComponent {
  /** Which of the two moods: from the route. */
  readonly step = input.required<MoodStep>();

  protected readonly journey = inject(JourneyService);
  protected readonly language = inject(LanguageService);
  protected readonly media = inject(MediaService);
  private readonly playlist = inject(PlaylistService);
  private readonly atlas = inject(AtlasService);
  private readonly router = inject(Router);

  protected readonly levels = computed(() => (this.step() === 'feel' ? this.journey.feel() : this.journey.goal()));
  protected readonly picked = computed(() => hasMood(this.levels()));
  protected readonly summary = computed(() => this.summaryOf(this.levels()));
  protected readonly start = computed(() => this.summaryOf(this.journey.feel()));
  /** Whether the person feels as down as they can say: the page then tells where somebody listens. */
  protected readonly lowest = computed(() => this.journey.feel()[DOWN_FACE] === TOP_LEVEL);
  protected readonly helplines = computed(() => HELPLINES_URLS[this.language.current()]);

  constructor() {
    // Downloaded while the person picks the faces, the atlas is there when the playlist is made.
    void this.atlas.ready().catch(() => undefined);
  }

  protected next(): void {
    if (this.step() === 'feel') {
      void this.router.navigate([SCREENS.goal]);
      return;
    }
    void this.playlist.build();
    this.journey.markReturning();
    void this.router.navigate([SCREENS.playlist]);
  }

  /** The faces picked, in words: "😢 sadness: a lot · 😌 peace: a little". */
  private summaryOf(levels: MoodLevels): string {
    const colon = this.language.colon();
    const parts = MOODS.flatMap((mood, index) => {
      const level = levels[index] ?? 0;
      const name = LEVEL_NAMES[level];
      return level > 0 && name !== undefined
        ? [`${mood.emoji} ${this.language.text(mood.name)}${colon}${this.language.text(name)}`]
        : [];
    });
    return parts.length > 0 ? parts.join(' · ') : this.language.text('mood.pick');
  }
}
