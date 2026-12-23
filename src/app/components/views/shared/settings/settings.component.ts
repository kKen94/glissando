import { ChangeDetectionStrategy, Component, type ElementRef, computed, inject, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { LANGUAGES, LANGUAGE_NAMES, REPORT_URL, SCREENS, SPOTIFY_APPS_URL } from '@constants';
import { closeSheet, closeSheetOnBackdrop, openSheet } from '@helpers';
import type { Language } from '@models';
import {
  ClipboardService,
  JourneyService,
  LanguageService,
  ListeningService,
  MediaService,
  SpotifyAuthService,
  SpotifyKeyService,
  ToastService,
} from '@services';

import { GenreSummaryComponent } from '../genre-summary/genre-summary.component';
import { IconComponent } from '../icon/icon.component';
import { LegalComponent } from '../legal/legal.component';
import { SpotifyLogoComponent } from '../spotify-logo/spotify-logo.component';

/** The settings sheet: language, the Spotify connection and its sharing, favorite genres, the guide and privacy. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenreSummaryComponent, IconComponent, LegalComponent, SpotifyLogoComponent, TranslatePipe],
  selector: 'gls-settings',
  templateUrl: './settings.component.html',
})
export class SettingsComponent {
  protected readonly language = inject(LanguageService);
  protected readonly auth = inject(SpotifyAuthService);
  protected readonly key = inject(SpotifyKeyService);
  protected readonly journey = inject(JourneyService);
  private readonly listening = inject(ListeningService);
  private readonly media = inject(MediaService);
  private readonly clipboard = inject(ClipboardService);
  private readonly toasts = inject(ToastService);
  private readonly router = inject(Router);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private pressed: EventTarget | null = null;

  protected readonly languages = LANGUAGES.map(code => ({ code, name: LANGUAGE_NAMES[code] }));
  protected readonly appsUrl = SPOTIFY_APPS_URL;
  protected readonly reportUrl = REPORT_URL;
  protected readonly shareLink = computed(() =>
    this.auth.connected() && !this.key.shared() ? this.key.shareLink() : undefined,
  );
  protected readonly hasGenres = computed(() => Object.keys(this.journey.genres()).length > 0);

  /** Opens the sheet. */
  open(): void {
    openSheet(this.dialog().nativeElement);
  }

  protected close(): void {
    closeSheet(this.dialog().nativeElement);
  }

  /** Remembers where a press on the sheet started: a tap closes it only when pressed on the backdrop too. */
  protected press(event: Event): void {
    this.pressed = event.target;
  }

  protected closeOnBackdrop(event: MouseEvent): void {
    closeSheetOnBackdrop(event, this.dialog().nativeElement, this.pressed);
  }

  protected chooseLanguage(language: Language): void {
    void this.language.choose(language);
  }

  protected connect(): void {
    this.close();
    this.journey.chooseMode('spotify');
    void this.router.navigate([SCREENS.key]);
  }

  protected disconnect(): void {
    this.auth.signOut();
    this.listening.clear();
  }

  protected async copyLink(link: string): Promise<void> {
    const copied = await this.clipboard.copy(link);
    this.toasts.show({
      text: copied ? 'common.copied' : this.media.finePointer() ? 'common.copyFailMouse' : 'common.copyFailTouch',
    });
  }

  protected changeGenres(): void {
    this.close();
    void this.router.navigate([SCREENS.genres]);
  }

  protected restartGuide(): void {
    this.close();
    this.journey.restartGuide();
    void this.router.navigate([SCREENS.welcome]);
  }
}
