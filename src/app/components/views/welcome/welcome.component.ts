import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SCREENS } from '@constants';
import { toHero } from '@helpers';
import type { Hero } from '@models';
import { SpotifyAuthService, SpotifyKeyService, ToastService } from '@services';

import { AboutComponent } from '../shared/about/about.component';
import { ConsentComponent } from '../shared/consent/consent.component';
import { FaceComponent } from '../shared/face/face.component';
import { SpotifyLogoComponent } from '../shared/spotify-logo/spotify-logo.component';

/**
 * The first screen: the name, what the app does in one sentence, and the way in; under it, how it works and the
 * questions people ask first. A person who arrives from a friend's link connects Spotify straight away.
 *
 * The glissando of faces is drawn twice, once for phones and once for wide windows, and the stylesheet shows one of
 * them: the two drawings differ in shape, not only in size.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'screen' },
  imports: [AboutComponent, ConsentComponent, FaceComponent, SpotifyLogoComponent, TranslatePipe],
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
