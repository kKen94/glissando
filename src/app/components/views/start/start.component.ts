import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SCREENS } from '@constants';
import type { Mode } from '@models';
import { JourneyService, SpotifyAuthService } from '@services';

import { IconComponent } from '../shared/icon/icon.component';
import { SpotifyLogoComponent } from '../shared/spotify-logo/spotify-logo.component';

/** With Spotify or without: the playlist saved in the person's account, or a list with a link to each song. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'screen' },
  imports: [IconComponent, SpotifyLogoComponent, TranslatePipe],
  selector: 'gls-start',
  template: `
    <main class="main">
      <h1 tabindex="-1">{{ 'start.title' | translate }}</h1>
      <div class="modes">
        <button type="button" class="option" data-automation="mode-spotify" (click)="choose('spotify')">
          <span class="option-icon"><gls-spotify-logo [size]="30" /></span>
          <span class="option-text">
            <b>{{ 'start.spotify.title' | translate }}</b>
            <span>{{ 'start.spotify.text' | translate }}</span>
            <small>{{ 'start.spotify.note' | translate }}</small>
          </span>
        </button>
        <button type="button" class="option" data-automation="mode-atlas" (click)="choose('atlas')">
          <span class="option-icon"><gls-icon name="list" /></span>
          <span class="option-text">
            <b>{{ 'start.atlas.title' | translate }}</b>
            <span>{{ 'start.atlas.text' | translate }}</span>
            <small>{{ 'start.atlas.note' | translate }}</small>
          </span>
        </button>
      </div>
    </main>
  `,
})
export class StartComponent {
  private readonly journey = inject(JourneyService);
  private readonly auth = inject(SpotifyAuthService);
  private readonly router = inject(Router);

  protected choose(mode: Mode): void {
    this.journey.chooseMode(mode);
    const next = mode === 'spotify' && !this.auth.connected() ? SCREENS.key : SCREENS.genres;
    void this.router.navigate([next]);
  }
}
