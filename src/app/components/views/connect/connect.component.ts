import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { CONNECT_REASONS, SCREENS } from '@constants';
import type { ConnectFailure, Screen } from '@models';
import { JourneyService, ListeningService, SpotifyAuthService, ToastService } from '@services';

import { ConsentComponent } from '../shared/consent/consent.component';

/**
 * Where Spotify's sign-in comes back: the page finishes connecting, starts reading the person's listening, and goes
 * on, or says what went wrong and what the person can do. Trying again signs in once more, so the consent line comes
 * with it.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'screen' },
  imports: [ConsentComponent, TranslatePipe],
  selector: 'gls-connect',
  template: `
    <main class="main">
      @if (failure(); as reason) {
        <h1 tabindex="-1">{{ 'connect.failed' | translate }}</h1>
        <p class="sub" data-automation="connect-reason">{{ reasons[reason] | translate }}</p>
        @if (canRetry()) {
          <gls-consent />
        }
      } @else {
        <h1 tabindex="-1" aria-live="polite">{{ 'connect.busy' | translate }}</h1>
        <div class="spinner" aria-hidden="true"></div>
      }
    </main>
    @if (failure()) {
      <div class="bar">
        @if (canRetry()) {
          <button type="button" class="button" data-automation="retry" (click)="retry()">
            {{ 'connect.retry' | translate }}
          </button>
        } @else {
          <button type="button" class="button" data-automation="check-key" (click)="checkKey()">
            {{ 'connect.checkKey' | translate }}
          </button>
        }
        <button type="button" class="link-button" data-automation="without-spotify" (click)="withoutSpotify()">
          {{ 'connect.withoutSpotify' | translate }}
        </button>
      </div>
    }
  `,
})
export class ConnectComponent {
  private readonly auth = inject(SpotifyAuthService);
  private readonly listening = inject(ListeningService);
  private readonly journey = inject(JourneyService);
  private readonly toasts = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly reasons = CONNECT_REASONS;
  protected readonly failure = signal<ConnectFailure | undefined>(undefined);
  /** Whether signing in again can help: a key or an account Spotify refuses needs the key checked first. */
  protected readonly canRetry = computed(() => {
    const reason = this.failure();
    return reason !== 'badKey' && reason !== 'notAllowed';
  });
  private returnTo: Screen = SCREENS.genres;

  constructor() {
    void this.finish();
  }

  protected async retry(): Promise<void> {
    try {
      await this.auth.signIn(this.returnTo);
    } catch {
      this.failure.set('unavailable');
    }
  }

  protected checkKey(): void {
    void this.router.navigate([SCREENS.key]);
  }

  protected withoutSpotify(): void {
    this.journey.chooseMode('atlas');
    void this.router.navigate([this.returnTo]);
  }

  private async finish(): Promise<void> {
    const outcome = await this.auth.finishSignIn();
    if (!outcome) {
      // Nothing to finish: this address was opened again, from the history or a bookmark.
      await this.router.navigate([SCREENS.welcome], { replaceUrl: true });
      return;
    }
    this.returnTo = outcome.returnTo;
    if (outcome.ok) {
      void this.listening.ensure();
      this.toasts.show({ text: 'spotify.connected' });
      await this.router.navigate([outcome.returnTo], { replaceUrl: true });
    } else {
      this.failure.set(outcome.reason);
    }
  }
}
