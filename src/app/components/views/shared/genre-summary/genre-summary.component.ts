import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { GENRE_FAMILIES } from '@constants';
import { JourneyService, LanguageService } from '@services';

/** The genres picked, in a line: "Rock (Indie rock, Grunge) · Jazz", or "nothing yet". */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  selector: 'gls-genre-summary',
  template: '{{ line() }}',
})
export class GenreSummaryComponent {
  private readonly journey = inject(JourneyService);
  private readonly language = inject(LanguageService);

  protected readonly line = computed(() => {
    // Read here so the line is written again in a new language.
    this.language.current();
    const genres = this.journey.genres();
    const parts = GENRE_FAMILIES.flatMap(family => {
      const choice = genres[family.id];
      if (choice === undefined) {
        return [];
      }
      const name = this.language.text(family.name);
      return [choice === 'all' ? name : `${name} (${choice.map(style => this.language.text(style)).join(', ')})`];
    });
    return parts.length > 0 ? parts.join(' · ') : this.language.text('genres.none');
  });
}
