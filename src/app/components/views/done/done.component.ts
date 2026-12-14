import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SCREENS } from '@constants';
import { moodColor } from '@helpers';
import { JourneyService, PlaylistService } from '@services';

import { IconComponent } from '../shared/icon/icon.component';
import { SpotifyLogoComponent } from '../shared/spotify-logo/spotify-logo.component';

/** The playlist is in Spotify: open it, or make another one. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'screen' },
  imports: [IconComponent, SpotifyLogoComponent, TranslatePipe],
  selector: 'gls-done',
  template: `
    <main class="main done">
      <div class="ring" [style.background]="ring()"><gls-icon name="check" /></div>
      <h1 tabindex="-1">{{ 'done.title' | translate }}</h1>
      @if (playlist.saved(); as saved) {
        <p class="lead" data-automation="done-text">
          {{ 'done.text' | translate: { name: saved.name, count: saved.count } }}
        </p>
        <a class="button" data-automation="open" target="_blank" rel="noopener" [href]="saved.url">
          <gls-spotify-logo />{{ 'done.open' | translate }}
        </a>
      }
      <button type="button" class="button secondary" data-automation="again" (click)="again()">
        {{ 'done.again' | translate }}
      </button>
    </main>
  `,
})
export class DoneComponent {
  protected readonly playlist = inject(PlaylistService);
  private readonly journey = inject(JourneyService);
  private readonly router = inject(Router);

  protected readonly ring = computed(
    () => `linear-gradient(135deg, ${moodColor(this.journey.feel())}, ${moodColor(this.journey.goal())})`,
  );

  protected again(): void {
    this.journey.startAgain();
    this.playlist.reset();
    void this.router.navigate([SCREENS.feel]);
  }
}
