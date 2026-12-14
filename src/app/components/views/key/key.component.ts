import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SCREENS, SPOTIFY_APP_NAME, SPOTIFY_DASHBOARD_URL } from '@constants';
import {
  ClipboardService,
  LanguageService,
  MediaService,
  PlaylistService,
  SpotifyAuthService,
  SpotifyKeyService,
  ToastService,
} from '@services';

import { IconComponent } from '../shared/icon/icon.component';
import { SpotifyLogoComponent } from '../shared/spotify-logo/spotify-logo.component';

/** A value to copy into Spotify's form: its field's name on that form, and the value. */
interface FormValue {
  readonly field: string;
  readonly value: () => string;
  readonly automation: string;
}

/** How long a copy button says "Copied". */
const COPIED_MS = 1_600;

/**
 * The guide to the person's own Spotify key, in three steps: open Spotify's dashboard, create the app with the values
 * shown, paste its Client ID back here. Then the person connects.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'screen' },
  imports: [IconComponent, SpotifyLogoComponent, TranslatePipe],
  selector: 'gls-key',
  templateUrl: './key.component.html',
})
export class KeyComponent {
  protected readonly key = inject(SpotifyKeyService);
  protected readonly auth = inject(SpotifyAuthService);
  protected readonly media = inject(MediaService);
  private readonly language = inject(LanguageService);
  private readonly clipboard = inject(ClipboardService);
  private readonly playlist = inject(PlaylistService);
  private readonly toasts = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly dashboardUrl = SPOTIFY_DASHBOARD_URL;
  protected readonly opened = signal(false);
  protected readonly invalid = signal(false);
  protected readonly pasteFailed = signal(false);
  protected readonly copied = signal<string | undefined>(undefined);
  protected readonly busy = signal(false);

  /** The values of Spotify's "Create app" form, with the address Spotify must send people back to. */
  protected readonly values: readonly FormValue[] = [
    { field: 'App name', value: () => SPOTIFY_APP_NAME, automation: 'app-name' },
    {
      field: 'App description',
      value: () => this.language.text('key.form.description'),
      automation: 'app-description',
    },
    { field: 'Redirect URI', value: () => this.key.redirectUri(), automation: 'redirect-uri' },
  ];

  /** The last characters of the saved key: enough to recognize it, without showing it whole. */
  protected readonly keyEnd = computed(() => this.key.clientId()?.slice(-4));

  /**
   * A value split where a line may break: after the slashes of an address, never inside `//`.
   *
   * @param value The value.
   * @returns Its pieces.
   */
  protected pieces(value: string): string[] {
    return value.match(/[^/]*\/+|[^/]+$/g) ?? [value];
  }

  protected async copy(value: FormValue): Promise<void> {
    if (await this.clipboard.copy(value.value())) {
      this.copied.set(value.automation);
      setTimeout(() => this.copied.update(current => (current === value.automation ? undefined : current)), COPIED_MS);
    } else {
      this.toasts.show({ text: this.media.finePointer() ? 'common.copyFailMouse' : 'common.copyFailTouch' });
    }
  }

  protected typed(event: Event): void {
    const input = event.target;
    if (input instanceof HTMLInputElement) {
      this.accept(input.value, false);
    }
  }

  protected async paste(): Promise<void> {
    const text = await this.clipboard.paste();
    this.pasteFailed.set(text === undefined);
    if (text !== undefined) {
      this.accept(text, true);
    }
  }

  protected change(): void {
    this.auth.signOut();
    this.key.forget();
    this.opened.set(true);
  }

  protected async connect(): Promise<void> {
    this.busy.set(true);
    try {
      await this.auth.signIn(this.returnTo());
    } catch {
      this.busy.set(false);
      this.toasts.show({ text: 'connect.unavailable' });
    }
  }

  protected next(): void {
    void this.router.navigate([this.returnTo()]);
  }

  /** Saves a Client ID; a wrong one is pointed out once it is whole, or at once when it was pasted. */
  private accept(text: string, pasted: boolean): void {
    const saved = this.key.save(text);
    const whole = text.replace(/\s+/g, '').length >= 32;
    this.invalid.set(!saved && (pasted || whole));
  }

  /** After connecting: back to the playlist when there is one, else on to the genres. */
  private returnTo(): typeof SCREENS.playlist | typeof SCREENS.genres {
    return this.playlist.songs().length > 0 ? SCREENS.playlist : SCREENS.genres;
  }
}
