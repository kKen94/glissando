import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { GENRE_FAMILIES, SCREENS } from '@constants';
import { isChoiceOf } from '@helpers';
import type { FamilyId, GenreStyle } from '@models';
import { JourneyService, LanguageService, ListeningService, MediaService } from '@services';

import { GenreSummaryComponent } from '../shared/genre-summary/genre-summary.component';
import { IconComponent } from '../shared/icon/icon.component';
import { ListeningNoteComponent } from '../shared/listening-note/listening-note.component';

/**
 * The music the person likes: a family first, then its exact genres, or all of them. With Spotify connected, the
 * families their listening points to are picked for them the first time, and offered again if they pick others.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'screen' },
  imports: [GenreSummaryComponent, IconComponent, ListeningNoteComponent, TranslatePipe],
  selector: 'gls-genres',
  templateUrl: './genres.component.html',
})
export class GenresComponent {
  protected readonly journey = inject(JourneyService);
  protected readonly language = inject(LanguageService);
  protected readonly media = inject(MediaService);
  protected readonly listening = inject(ListeningService);
  private readonly router = inject(Router);

  protected readonly families = GENRE_FAMILIES;
  protected readonly returnTo = SCREENS.genres;
  protected readonly open = signal<FamilyId | undefined>(undefined);
  protected readonly openFamily = computed(() => GENRE_FAMILIES.find(family => family.id === this.open()));
  protected readonly picked = computed(() => Object.keys(this.journey.genres()).length > 0);

  /**
   * The families the person's listening points to, once it is read: empty when none of it is known to the page, and
   * undefined until it is read.
   */
  protected readonly suggested = computed(() => this.listening.taste()?.families);

  constructor() {
    // When the listening is read and the genres were never set, its families become the person's genres. Once set, by
    // the person or by this, even emptied, they stay theirs: the families wait for "Use these".
    void this.listening.ensure().then(() => {
      const families = this.suggested() ?? [];
      if (families.length > 0 && !this.journey.genresSet()) {
        this.journey.useFamilies(families);
      }
    });
  }

  protected toggleOpen(family: FamilyId): void {
    this.open.update(open => (open === family ? undefined : family));
  }

  protected isPicked(family: FamilyId, style: GenreStyle): boolean {
    const choice = this.journey.genres()[family];
    return choice !== undefined && choice !== 'all' && choice.includes(style);
  }

  /**
   * Whether the genres picked are exactly these families.
   *
   * @param families The families of the listening.
   * @returns Whether they are what is picked.
   */
  protected inUse(families: readonly FamilyId[]): boolean {
    return isChoiceOf(this.journey.genres(), families);
  }

  /**
   * The families by name, in the current language: "Rock · Pop".
   *
   * @param families The families of the listening.
   * @returns Their names.
   */
  protected namesOf(families: readonly FamilyId[]): string {
    // Read here so the names are written again in a new language.
    this.language.current();
    return families
      .flatMap(id => GENRE_FAMILIES.filter(family => family.id === id))
      .map(family => this.language.text(family.name))
      .join(' · ');
  }

  protected use(families: readonly FamilyId[]): void {
    this.journey.useFamilies(families);
  }

  protected next(): void {
    void this.router.navigate([SCREENS.details]);
  }
}
