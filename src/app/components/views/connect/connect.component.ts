import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SCREENS } from '@constants';
import type { ConnectFailure, Screen } from '@models';
import { JourneyService, SpotifyAuthService, ToastService } from '@services';

/** What each failure tells the person, as a translation key. */
const REASONS: Readonly<Record<ConnectFailure, string>> = {
  denied: 'connect.denied',
  notAllowed: 'connect.notAllowed',
  badKey: 'connect.badKey',
  expired: 'connect.expired',
  unavailable: 'connect.unavailable',
};

/**
 * Where Spotify's sign-in comes back: the page finishes connecting and goes on, or says what went wrong and what the
 * person can do.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'screen' },
  imports: [TranslatePipe],
  selector: 'gls-connect',
  template: `
    <main class="main">
      @if (failure(); as reason) {
        <h1 tabindex="-1">{{ 'connect.failed' | translate }}</h1>
        <p class="sub" data-automation="connect-reason">{{ reasons[reason] | translate }}</p>
      } @else {
        <h1 tabindex="-1" aria-live="polite">{{ 'connect.busy' | translate }}</h1>
        <div class="spinner" aria-hidden="true"></div>
      }
    </main>
    @if (failure(); as reason) {
      <div class="bar">
        @if (reason === 'badKey' || reason === 'notAllowed') {
          <button type="button" class="button" data-automation="check-key" (click)="checkKey()">
            {{ 'connect.checkKey' | translate }}
          </button>
        } @else {
          <button type="button" class="button" data-automation="retry" (click)="retry()">
            {{ 'connect.retry' | translate }}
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
  private readonly journey = inject(JourneyService);
  private readonly toasts = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly reasons = REASONS;
  protected readonly failure = signal<ConnectFailure | undefined>(undefined);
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
      this.toasts.show({ text: 'spotify.connected' });
      await this.router.navigate([outcome.returnTo], { replaceUrl: true });
    } else {
      this.failure.set(outcome.reason);
    }
  }
}
