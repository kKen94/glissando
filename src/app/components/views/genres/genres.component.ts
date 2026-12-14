import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { GENRE_FAMILIES, SCREENS } from '@constants';
import type { FamilyId, GenreStyle } from '@models';
import { JourneyService, LanguageService, MediaService } from '@services';

import { GenreSummaryComponent } from '../shared/genre-summary/genre-summary.component';
import { IconComponent } from '../shared/icon/icon.component';

/** The music the person likes: a family first, then its exact genres, or all of them. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'screen' },
  imports: [GenreSummaryComponent, IconComponent, TranslatePipe],
  selector: 'gls-genres',
  templateUrl: './genres.component.html',
})
export class GenresComponent {
  protected readonly journey = inject(JourneyService);
  protected readonly language = inject(LanguageService);
  protected readonly media = inject(MediaService);
  private readonly router = inject(Router);

  protected readonly families = GENRE_FAMILIES;
  protected readonly open = signal<FamilyId | undefined>(undefined);
  protected readonly openFamily = computed(() => GENRE_FAMILIES.find(family => family.id === this.open()));
  protected readonly picked = computed(() => Object.keys(this.journey.genres()).length > 0);

  protected toggleOpen(family: FamilyId): void {
    this.open.update(open => (open === family ? undefined : family));
  }

  protected isPicked(family: FamilyId, style: GenreStyle): boolean {
    const choice = this.journey.genres()[family];
    return choice !== undefined && choice !== 'all' && choice.includes(style);
  }

  protected next(): void {
    void this.router.navigate([SCREENS.details]);
  }
}
