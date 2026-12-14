import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SCREENS } from '@constants';
import { SpotifyAuthService, SpotifyKeyService, ToastService } from '@services';

import { SpotifyLogoComponent } from '../shared/spotify-logo/spotify-logo.component';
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
 * The first screen: the name, what the app does in one sentence, and the way in. A person who arrives from a friend's
 * link connects Spotify straight away.
 *
 * The glissando of faces is drawn twice, once for phones and once for wide windows, and the stylesheet shows one of
 * them: the two drawings differ in shape, not only in size.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'screen' },
  imports: [SpotifyLogoComponent, TranslatePipe],
  selector: 'gls-welcome',
  styleUrl: './welcome.component.scss',
  templateUrl: './welcome.component.html',
})
export class WelcomeComponent {
  private readonly auth = inject(SpotifyAuthService);
  private readonly key = inject(SpotifyKeyService);
  private readonly toasts = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly heroes: readonly Hero[] = [toHero('phone'), toHero('desktop')];

  /** Whether the person came from a friend's link and has not connected yet. */
  protected readonly friend = computed(() => this.key.shared() && !this.auth.connected());

  protected readonly busy = signal(false);

  protected start(): void {
    void this.router.navigate([SCREENS.start]);
  }

  protected async connect(): Promise<void> {
    this.busy.set(true);
    try {
      await this.auth.signIn(SCREENS.genres);
    } catch {
      this.busy.set(false);
      this.toasts.show({ text: 'connect.unavailable' });
    }
  }
}
