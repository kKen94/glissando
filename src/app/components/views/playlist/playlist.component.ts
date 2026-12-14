import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { FAMILIARITY_TEXTS, MOODS, PLAYLIST_SIZE, SCREENS } from '@constants';
import { durationOf, moodColor, strongestFaces } from '@helpers';
import { type AtlasSong, SpotifyError } from '@models';
import {
  ClipboardService,
  JourneyService,
  LanguageService,
  ListeningService,
  MediaService,
  PlaylistService,
  SpotifyAuthService,
  ToastService,
} from '@services';

import { IconComponent } from '../shared/icon/icon.component';
import { ListeningNoteComponent } from '../shared/listening-note/listening-note.component';
import { SpotifyLogoComponent } from '../shared/spotify-logo/spotify-logo.component';

/**
 * The playlist: its name and size, the songs from the start to the arrival with 👍 and 👎, and saving it in Spotify,
 * or copying it without Spotify. The songs the person plays most, or by artists they play, say so; a playlist made
 * before their listening was read can be made again with it.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'screen' },
  imports: [IconComponent, ListeningNoteComponent, NgTemplateOutlet, SpotifyLogoComponent, TranslatePipe],
  selector: 'gls-playlist',
  templateUrl: './playlist.component.html',
})
export class PlaylistComponent {
  protected readonly playlist = inject(PlaylistService);
  protected readonly auth = inject(SpotifyAuthService);
  protected readonly media = inject(MediaService);
  private readonly listening = inject(ListeningService);
  private readonly language = inject(LanguageService);
  private readonly journey = inject(JourneyService);
  private readonly clipboard = inject(ClipboardService);
  private readonly toasts = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly sizes = PLAYLIST_SIZE;
  protected readonly returnTo = SCREENS.playlist;
  protected readonly busy = signal(false);
  private likedBefore = false;

  /** The band at the top: from the color and faces of the start to those of the arrival. */
  protected readonly band = computed(() => ({
    from: moodColor(this.journey.feel()),
    to: moodColor(this.journey.goal()),
    fromFaces: strongestFaces(this.journey.feel()),
    toFaces: strongestFaces(this.journey.goal()),
  }));

  protected readonly duration = computed(() => durationOf(this.playlist.minutes()));

  /** The line under each song: whether the person plays it or its artist, and whether Spotify lacks it. */
  protected readonly notes = computed(() => {
    // Read here so the lines are written again in a new language.
    this.language.current();
    return this.playlist
      .songs()
      .map(planned =>
        [
          planned.familiar === undefined ? undefined : this.language.text(FAMILIARITY_TEXTS[planned.familiar]),
          planned.track === null ? this.language.text('playlist.missing') : undefined,
        ]
          .filter(part => part !== undefined)
          .join(' · '),
      );
  });

  /** What a screen reader says for each song: its title, artist, line, and where it opens. */
  protected readonly labels = computed(() => {
    const notes = this.notes();
    const open = this.language.text('playlist.open');
    return this.playlist
      .songs()
      .map(({ song }, index) => `${[song.title, song.artist, notes[index]].filter(Boolean).join(', ')}. ${open}`);
  });

  /** Whether to offer the playlist again with the person's listening: read now, and not known when it was made. */
  protected readonly offerRebuild = computed(
    () => this.listening.taste() !== undefined && !this.playlist.withListening() && this.playlist.saved() === undefined,
  );

  constructor() {
    void this.playlist.lookUp();
  }

  /**
   * A cover made of the song's two strongest moods, until Spotify's cover arrives.
   *
   * @param song The song.
   * @param index Its place, which moves the light spot so neighboring covers differ.
   * @returns A CSS background.
   */
  protected placeholder(song: AtlasSong, index: number): string {
    const faces = MOODS.map((mood, face) => ({ color: mood.color, level: song.moods[face] ?? 0 }))
      .filter(face => face.level > 0)
      .sort((a, b) => b.level - a.level);
    const first = faces[0]?.color ?? MOODS[0].color;
    const second = faces[1]?.color ?? first;
    const x = 20 + ((index * 37) % 60);
    const y = 20 + ((index * 53) % 60);
    return `radial-gradient(circle at ${x}% ${y}%, rgb(255 255 255 / 50%) 0 13%, transparent 14%), linear-gradient(135deg, ${first}, ${second})`;
  }

  protected rename(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.playlist.rename(event.target.value);
    }
  }

  protected resize(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.playlist.resize(Number(event.target.value));
      void this.playlist.lookUp();
    }
  }

  protected like(index: number): void {
    if (this.playlist.toggleLike(index) && !this.likedBefore) {
      this.likedBefore = true;
      this.toasts.show({ text: 'playlist.liked' });
    }
  }

  protected change(index: number): void {
    if (this.playlist.change(index)) {
      this.toasts.show({ text: 'playlist.changed', undo: () => this.playlist.undo() });
      void this.playlist.lookUp();
    } else {
      this.toasts.show({ text: 'playlist.noMoreSongs' });
    }
  }

  protected async add(): Promise<void> {
    this.busy.set(true);
    try {
      await this.playlist.save();
      await this.router.navigate([SCREENS.done]);
    } catch (error) {
      const disconnected = error instanceof SpotifyError && error.reason === 'notConnected';
      this.toasts.show({ text: disconnected ? 'playlist.reconnect' : 'playlist.failed' });
    } finally {
      this.busy.set(false);
    }
  }

  protected async copy(): Promise<void> {
    const copied = await this.clipboard.copy(this.playlist.asText());
    this.toasts.show({
      text: copied ? 'playlist.copied' : this.media.finePointer() ? 'common.copyFailMouse' : 'common.copyFailTouch',
    });
  }

  protected connect(): void {
    this.journey.chooseMode('spotify');
    void this.router.navigate([SCREENS.key]);
  }

  protected rebuild(): void {
    this.playlist.build();
    this.toasts.show({ text: 'playlist.rebuilt' });
    void this.playlist.lookUp();
  }
}
