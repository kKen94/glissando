import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Spotify's icon, next to what comes from Spotify or goes to it. Decorative by default; with a label it names Spotify
 * as the source of the songs, as Spotify's design guidelines ask. To be replaced with the official asset before launch.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  selector: 'gls-spotify-logo',
  template: `
    <svg
      class="spotify-logo"
      viewBox="0 0 24 24"
      [attr.width]="size()"
      [attr.height]="size()"
      [attr.role]="labelled() ? 'img' : null"
      [attr.aria-label]="labelled() ? 'Spotify' : null"
      [attr.aria-hidden]="labelled() ? null : 'true'"
    >
      <circle cx="12" cy="12" r="12" fill="#1ED760" />
      <path
        d="M6.3 9.2c3.8-1.2 8.3-.9 11.5 1.1M6.9 12.4c3.2-.9 6.9-.6 9.6 1.1M7.5 15.5c2.6-.7 5.3-.5 7.4.8"
        fill="none"
        stroke="#000"
        stroke-width="1.7"
        stroke-linecap="round"
      />
    </svg>
  `,
})
export class SpotifyLogoComponent {
  /** The width and height, in pixels. */
  readonly size = input(22);

  /** Whether a screen reader reads it as "Spotify". */
  readonly labelled = input(false);
}
