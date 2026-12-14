import { UpperCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { filter, map } from 'rxjs';

import { FLOWS, LANGUAGES, LANGUAGE_NAMES, SCREENS, type Screen, isLanguage, screenOf } from '@constants';
import { JourneyService, LanguageService, PlaylistService, SpotifyKeyService } from '@services';

import { IconComponent } from '../icon/icon.component';
import { SettingsComponent } from '../settings/settings.component';

/** Where a dot of the progress stands: a step done, the step on screen, or one to come. */
type Dot = 'done' | 'on' | 'next';

/**
 * The bar above every screen: back, the dots of the way through the page, and the language picker on the welcome
 * screen or the settings everywhere else.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, SettingsComponent, TranslatePipe, UpperCasePipe],
  selector: 'gls-top-bar',
  templateUrl: './top-bar.component.html',
})
export class TopBarComponent {
  protected readonly language = inject(LanguageService);
  private readonly journey = inject(JourneyService);
  private readonly key = inject(SpotifyKeyService);
  private readonly playlist = inject(PlaylistService);
  private readonly router = inject(Router);

  protected readonly screens = SCREENS;
  protected readonly languages = LANGUAGES.map(code => ({ code, name: LANGUAGE_NAMES[code] }));

  /** The screen on show. */
  protected readonly screen = toSignal(
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      map(() => screenOf(this.router.url)),
    ),
    { initialValue: screenOf(this.router.url) },
  );

  /** The dots of the way through the page, when the screen is one of its steps. */
  protected readonly dots = computed<readonly Dot[] | undefined>(() => {
    const steps: readonly Screen[] = FLOWS[this.journey.flow()];
    const current = steps.indexOf(this.screen() ?? SCREENS.welcome);
    return current < 0 ? undefined : steps.map((_, index) => this.dotAt(index, current));
  });

  /** Where back goes: the step before, along the way the person came. */
  protected readonly back = computed<Screen | undefined>(() => {
    switch (this.screen()) {
      case SCREENS.start:
        return SCREENS.welcome;
      case SCREENS.key:
        return this.playlist.songs().length > 0 ? SCREENS.playlist : SCREENS.start;
      case SCREENS.genres:
        return this.genresBack();
      case SCREENS.details:
        return SCREENS.genres;
      case SCREENS.feel:
        return this.journey.returning() ? undefined : SCREENS.details;
      case SCREENS.goal:
        return SCREENS.feel;
      case SCREENS.playlist:
        return SCREENS.goal;
      default:
        return undefined;
    }
  });

  protected goBack(): void {
    const target = this.back();
    if (target !== undefined) {
      void this.router.navigate([target]);
    }
  }

  /**
   * Switches the interface to the language picked in the menu.
   *
   * @param event The `change` event of the language menu.
   */
  protected onLanguageChange(event: Event): void {
    const menu = event.target;
    if (menu instanceof HTMLSelectElement && isLanguage(menu.value)) {
      void this.language.choose(menu.value);
    }
  }

  private dotAt(index: number, current: number): Dot {
    if (index < current) {
      return 'done';
    }
    return index === current ? 'on' : 'next';
  }

  private genresBack(): Screen {
    if (this.journey.returning()) {
      return SCREENS.feel;
    }
    if (this.key.shared()) {
      return SCREENS.welcome;
    }
    return this.journey.mode() === 'atlas' ? SCREENS.start : SCREENS.key;
  }
}
