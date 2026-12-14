import { UpperCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { LANGUAGES, LANGUAGE_NAMES, isLanguage } from '@constants';
import { LanguageService } from '@services';

import { HERO_FACES, HERO_GEOMETRIES, type HeroId } from './welcome-hero.constants';

/** One drawing as the template reads it: the geometry, the gradient's id and each face with its place. */
interface Hero {
  readonly id: HeroId;
  readonly geometry: (typeof HERO_GEOMETRIES)[HeroId];
  readonly gradientId: string;
  readonly faces: readonly { emoji: string; color: string; order: number; transform: string }[];
}

const toHero = (id: HeroId): Hero => ({
  id,
  geometry: HERO_GEOMETRIES[id],
  // The stroke refers to the gradient by URL. With <base href> some browsers resolve `url(#…)` against the base URL,
  // which is this screen's own URL only because the welcome screen is the root route: keep the drawing there.
  gradientId: `glissando-${id}`,
  faces: HERO_FACES.map(({ emoji, color, at }, order) => ({
    emoji,
    color,
    order,
    transform: `translate(${at[id].join(' ')})`,
  })),
});

/**
 * The first screen: the name, what the app does in one sentence, and the language picker.
 *
 * The glissando of faces is drawn twice, once for phones and once for wide windows, and the stylesheet shows one of
 * them: the two drawings differ in shape, not only in size.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, UpperCasePipe],
  selector: 'gls-welcome',
  styleUrl: './welcome.component.scss',
  templateUrl: './welcome.component.html',
})
export class WelcomeComponent {
  protected readonly language = inject(LanguageService);
  protected readonly languages = LANGUAGES.map(code => ({ code, name: LANGUAGE_NAMES[code] }));
  protected readonly heroes: readonly Hero[] = [toHero('phone'), toHero('desktop')];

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
}
