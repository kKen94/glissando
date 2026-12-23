import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  type ElementRef,
  Injector,
  type Signal,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { FAMILIARITY_TEXTS, MINUTES_PER_SONG, MOODS, PLAYLIST_SIZE, SCREENS, SIZE_SETTLE_MS } from '@constants';
import { clampSize, durationOf, moodColor, strongestFaces } from '@helpers';
import { type AtlasSong, SpotifyError } from '@models';
import {
  ClipboardService,
  FeedbackService,
  JourneyService,
  LanguageService,
  ListeningService,
  MediaService,
  PlaylistService,
  SpotifyAuthService,
  ToastService,
} from '@services';

import { FacePickerComponent } from '../shared/face-picker/face-picker.component';
import { IconComponent } from '../shared/icon/icon.component';
import { ListeningNoteComponent } from '../shared/listening-note/listening-note.component';
import { SpotifyLogoComponent } from '../shared/spotify-logo/spotify-logo.component';

/**
 * The playlist: its name and size, the songs from the start to the arrival with 👍, 👎 and a face to correct, and
 * saving it in Spotify, or copying it without Spotify. The songs the person plays most, or by artists they play, say
 * so; a playlist made before their listening was read can be made again with it.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'screen' },
  imports: [
    FacePickerComponent,
    IconComponent,
    ListeningNoteComponent,
    NgTemplateOutlet,
    SpotifyLogoComponent,
    TranslatePipe,
  ],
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
  private readonly feedback = inject(FeedbackService);
  private readonly clipboard = inject(ClipboardService);
  private readonly toasts = inject(ToastService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);

  protected readonly sizes = PLAYLIST_SIZE;
  protected readonly returnTo = SCREENS.playlist;
  protected readonly busy = signal(false);
  private likedBefore = false;
  /** The number of songs the slider points at while it moves, before the list is planned for it. */
  private readonly asked = signal<number | undefined>(undefined);
  private settling: ReturnType<typeof setTimeout> | undefined;
  private readonly preview = viewChild.required<ElementRef<HTMLElement>>('preview');
  private readonly faces = viewChildren<ElementRef<HTMLButtonElement>>('face');
  private readonly changers = viewChildren<ElementRef<HTMLButtonElement>>('changer');

  /** The key of the song with the ten faces open under it; undefined when none has. */
  protected readonly picking = signal<string | undefined>(undefined);

  /** The band at the top: from the color and faces of the start to those of the arrival of the playlist. */
  protected readonly band = computed(() => ({
    from: moodColor(this.playlist.feel()),
    to: moodColor(this.playlist.goal()),
    fromFaces: strongestFaces(this.playlist.feel()),
    toFaces: strongestFaces(this.playlist.goal()),
  }));

  /**
   * The count beside the slider: the number it points at while it moves, then the songs of the list; while the songs
   * are gathered, or none was found, the number asked for.
   */
  protected readonly count = computed(
    () => this.asked() ?? (this.playlist.status() === 'ready' ? this.playlist.songs().length : this.playlist.size()),
  );

  protected readonly duration = computed(() => durationOf(this.count() * MINUTES_PER_SONG));

  /**
   * The line under each song: whether the person plays it or its artist, whether its mood comes from the sound alone,
   * whether it is only the nearest song left for its place, and whether Spotify lacks it.
   */
  protected readonly notes = computed(() => {
    // Read here so the lines are written again in a new language.
    this.language.current();
    return this.playlist
      .songs()
      .map(planned =>
        [
          planned.familiar === undefined ? undefined : this.language.text(FAMILIARITY_TEXTS[planned.familiar]),
          planned.song.read || planned.song.lyrics === 'none' || planned.corrected
            ? undefined
            : this.language.text('playlist.soundOnly'),
          planned.approximate ? this.language.text('playlist.approximate') : undefined,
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

  /** The open services that did not answer while the playlist was made, as a list in the page's language. */
  protected readonly late = computed(() => {
    const sources = this.playlist.failedSources();
    return sources.length === 0
      ? ''
      : new Intl.ListFormat(this.language.current(), { type: 'conjunction' }).format(sources);
  });

  /** Whether to offer the playlist again with the person's listening: read now, and not known when it was made. */
  protected readonly offerRebuild = computed(
    () => this.listening.taste() !== undefined && !this.playlist.withListening() && this.playlist.saved() === undefined,
  );

  /** Whether the person corrected a face, now or on another day: they know they can, so the line about it goes. */
  protected readonly taught = computed(() => this.feedback.faces().size > 0);

  constructor() {
    // Each playlist made, here or before the screen opened, is looked up on Spotify for its covers and links.
    effect(() => {
      if (this.playlist.status() === 'ready') {
        untracked(() => void this.playlist.lookUp());
      }
    });
    // A number the slider pointed at for less than a moment, as the screen closed, is not planned.
    inject(DestroyRef).onDestroy(() => clearTimeout(this.settling));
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

  /** The face at a place of the scale, with its emoji, its color and its name. */
  protected moodOf(face: number): (typeof MOODS)[number] {
    return MOODS[face] as (typeof MOODS)[number];
  }

  protected rename(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.playlist.rename(event.target.value);
    }
  }

  /**
   * Follows the slider: the count at once, the list once the slider rests for a moment or is let go, so a drag across
   * many sizes plans the list once.
   *
   * @param event The slider's input.
   */
  protected pickSize(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.asked.set(clampSize(Number(event.target.value)));
      clearTimeout(this.settling);
      this.settling = setTimeout(() => void this.resize(), SIZE_SETTLE_MS);
    }
  }

  /** Plans the list for the number the slider points at. */
  protected async resize(): Promise<void> {
    clearTimeout(this.settling);
    const size = this.asked();
    if (size === undefined) {
      return;
    }
    await this.playlist.resize(size);
    // A number picked while the list was planned is planned next, and the count keeps showing it.
    if (this.asked() === size) {
      this.asked.set(undefined);
    }
    void this.playlist.lookUp();
  }

  protected like(index: number): void {
    if (this.playlist.toggleLike(index) && !this.likedBefore) {
      this.likedBefore = true;
      this.toasts.show({ text: 'playlist.liked' });
    }
  }

  protected async change(index: number): Promise<void> {
    if (await this.playlist.change(index)) {
      this.focusOn(this.changers, index);
      this.toasts.show({ text: 'playlist.changed', undo: () => this.playlist.undo() });
      void this.playlist.lookUp();
    } else {
      this.toasts.show({ text: 'playlist.noMoreSongs' });
    }
  }

  /**
   * Opens the ten faces under a song, or closes them.
   *
   * @param key The song's key.
   */
  protected togglePicker(key: string): void {
    this.picking.update(open => (open === key ? undefined : key));
  }

  /**
   * Closes the ten faces, and goes back to the face they opened from.
   *
   * @param index The song's place.
   */
  protected closePicker(index: number): void {
    this.picking.set(undefined);
    this.focusOn(this.faces, index);
  }

  protected async correct(index: number, face: number): Promise<void> {
    const moved = await this.playlist.correct(index, face);
    this.closePicker(index);
    this.toasts.show({
      text: moved ? 'playlist.face.moved' : 'playlist.face.kept',
      params: { face: this.moodOf(face).emoji },
      undo: () => this.playlist.undo(),
    });
    if (moved) {
      void this.playlist.lookUp();
    }
  }

  /**
   * Gives the focus to a song's button once the list has settled. The song there may be another one by now, and the
   * button tapped went with the one before: from the keyboard, the person would start again from the top of the page.
   */
  private focusOn(buttons: Signal<readonly ElementRef<HTMLButtonElement>[]>, index: number): void {
    afterNextRender(() => buttons()[index]?.nativeElement.focus({ preventScroll: true }), { injector: this.injector });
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

  protected async rebuild(): Promise<void> {
    await this.playlist.build();
    this.toasts.show({ text: 'playlist.rebuilt' });
  }

  /**
   * Makes the playlist again after no song, or not every song, could be downloaded. The button goes as the songs are
   * gathered: the focus moves first to the heading of the list, so it does not fall back to the top of the page.
   */
  protected retry(): void {
    this.preview().nativeElement.focus();
    void this.playlist.build();
  }
}
