import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';

import { MAX_ARTISTS, NO_MOODS, NO_TASTE, STORAGE_KEYS, TOP_LEVEL } from '@constants';
import {
  choiceOfFamilies,
  familiesFromListeningOf,
  genresOf,
  isDecade,
  isLyrics,
  isRecord,
  levelsOf,
  stringsOf,
  toggled,
  withoutFamilies,
} from '@helpers';
import type {
  AtlasWanted,
  Decade,
  FamilyId,
  Flow,
  GenreStyle,
  Lyrics,
  Mode,
  MoodLevels,
  MoodStep,
  Taste,
} from '@models';

import { SpotifyAuthService } from './spotify-auth.service';
import { SpotifyKeyService } from './spotify-key.service';
import { StorageService } from './storage.service';

/**
 * Where a person is on their way through the page: how they use it, their tastes, and the two moods of the playlist.
 * The tastes are remembered across visits; the moods only until the tab closes, enough to come back from Spotify.
 */
@Injectable({ providedIn: 'root' })
export class JourneyService {
  private readonly storage = inject(StorageService);
  private readonly key = inject(SpotifyKeyService);
  private readonly auth = inject(SpotifyAuthService);
  private readonly taste = signal<Taste>(this.loadTaste());
  private readonly moods = signal<Readonly<Record<MoodStep, MoodLevels>>>(this.loadMoods());
  // Read once per visit: a person who makes their first playlist keeps the dots of their first visit until it ends.
  private readonly returningVisit = signal(this.taste().returning);

  readonly mode = computed(() => this.taste().mode);
  readonly genres = computed(() => this.taste().genres);
  /** Whether the genres were ever set: see {@link Taste.genresSet}. */
  readonly genresSet = computed(() => this.taste().genresSet);
  /**
   * The genres the person picked by hand: the families their listening picked are left out, as they start no radio of
   * the open services. See {@link Taste.familiesFromListening}.
   */
  readonly handPickedGenres = computed(() => withoutFamilies(this.taste().genres, this.taste().familiesFromListening));
  readonly artists = computed(() => this.taste().artists);
  readonly decades = computed(() => this.taste().decades);
  readonly lyrics = computed(() => this.taste().lyrics);
  /** Whether this visit started from the moods, as it does after a first playlist. */
  readonly returning = this.returningVisit.asReadonly();
  readonly feel = computed(() => this.moods().feel);
  readonly goal = computed(() => this.moods().goal);

  /** The way through the page the dots of the top bar show. */
  readonly flow = computed<Flow>(() => {
    if (this.returning()) {
      return 'returning';
    }
    if (this.key.shared()) {
      return 'friend';
    }
    return this.mode() === 'atlas' ? 'atlas' : 'spotify';
  });

  constructor() {
    // What the listening picked goes with the connection: the genres picked by hand stay.
    effect(() => {
      if (!this.auth.connected()) {
        untracked(() => this.forgetListening());
      }
    });
  }

  /**
   * Remembers how the person uses the page.
   *
   * @param mode With or without Spotify.
   */
  chooseMode(mode: Mode): void {
    this.updateTaste({ mode });
  }

  /**
   * Picks or drops a whole family of genres, by hand.
   *
   * @param family The family.
   */
  toggleFamily(family: FamilyId): void {
    const genres = { ...this.genres() };
    if (genres[family] === 'all') {
      delete genres[family];
    } else {
      genres[family] = 'all';
    }
    this.updateTaste({ genres, genresSet: true, familiesFromListening: this.listenedBut(family) });
  }

  /**
   * Picks these families whole, in place of the genres picked before, as the person's listening suggests them.
   *
   * @param families The families.
   */
  useFamilies(families: readonly FamilyId[]): void {
    this.updateTaste({
      genres: choiceOfFamilies(families),
      genresSet: true,
      familiesFromListening: [...new Set(families)],
    });
  }

  /**
   * Picks or drops one genre, by hand. Picking one in a family taken whole keeps only that genre.
   *
   * @param family The genre's family.
   * @param style The genre.
   */
  toggleStyle(family: FamilyId, style: GenreStyle): void {
    const genres = { ...this.genres() };
    const current = genres[family];
    const styles = toggled(current === 'all' || current === undefined ? [] : current, style);
    if (styles.length === 0) {
      delete genres[family];
    } else {
      genres[family] = styles;
    }
    this.updateTaste({ genres, genresSet: true, familiesFromListening: this.listenedBut(family) });
  }

  /**
   * Adds a favorite artist, at most {@link MAX_ARTISTS}, each once.
   *
   * @param name The name as typed.
   * @returns Whether it was added.
   */
  addArtist(name: string): boolean {
    const artist = name.trim().replace(/\s+/g, ' ');
    const artists = this.artists();
    const known = artists.some(other => other.toLocaleLowerCase() === artist.toLocaleLowerCase());
    if (artist === '' || known || artists.length >= MAX_ARTISTS) {
      return false;
    }
    this.updateTaste({ artists: [...artists, artist] });
    return true;
  }

  /**
   * Removes a favorite artist.
   *
   * @param index Its place in the list.
   */
  removeArtist(index: number): void {
    this.updateTaste({ artists: this.artists().filter((_, other) => other !== index) });
  }

  /**
   * Prefers a decade, or stops preferring it.
   *
   * @param decade The decade.
   */
  toggleDecade(decade: Decade): void {
    this.updateTaste({ decades: toggled(this.decades(), decade) });
  }

  /**
   * Prefers a language of the lyrics, or stops preferring it.
   *
   * @param lyrics The language.
   */
  toggleLyrics(lyrics: Lyrics): void {
    this.updateTaste({ lyrics: toggled(this.lyrics(), lyrics) });
  }

  /** Forgets the optional details: artists, decades and languages. */
  skipDetails(): void {
    this.updateTaste({ artists: [], decades: [], lyrics: [] });
  }

  /**
   * Raises a face by one level, back to none after the top: a tap more says "more".
   *
   * @param step The mood it belongs to.
   * @param index The face, in the order of the moods.
   */
  stepFace(step: MoodStep, index: number): void {
    const levels = this.moods()[step].map((level, other) => (other === index ? (level + 1) % (TOP_LEVEL + 1) : level));
    this.moods.update(moods => ({ ...moods, [step]: levels }));
    this.storage.write('session', STORAGE_KEYS.moods, this.moods());
  }

  /** Remembers that the person has made a playlist: the next visit starts from the moods. */
  markReturning(): void {
    this.updateTaste({ returning: true });
  }

  /** Starts another playlist from the moods, as a returning visit does. */
  startAgain(): void {
    this.returningVisit.set(true);
    this.clearMoods();
  }

  /** Shows the guide again from the welcome screen, as on the first visit. */
  restartGuide(): void {
    this.returningVisit.set(false);
    this.updateTaste({ returning: false });
  }

  /** Clears the moods, to make another playlist. */
  clearMoods(): void {
    this.moods.set({ feel: NO_MOODS, goal: NO_MOODS });
    this.storage.remove('session', STORAGE_KEYS.moods);
  }

  /**
   * What a playlist for these choices wants of the atlas.
   *
   * @param seed The chance of the playlist.
   * @param played How much the person plays each artist, by comparable name.
   * @returns The genres, the decades, the languages and the artists picked, with those and the seed.
   */
  wanted(seed: number, played: ReadonlyMap<string, number>): AtlasWanted {
    return {
      genres: this.genres(),
      decades: this.decades(),
      lyrics: this.lyrics(),
      artists: this.artists(),
      played,
      seed,
    };
  }

  /**
   * Forgets the families the listening picked, as when the person disconnects Spotify. Without the genres picked by
   * hand, nothing was set: the genres are the person's to pick again, or for the next listening to pick.
   */
  private forgetListening(): void {
    const listened = this.taste().familiesFromListening;
    if (listened.length > 0) {
      const genres = withoutFamilies(this.genres(), listened);
      this.updateTaste({ genres, genresSet: Object.keys(genres).length > 0, familiesFromListening: [] });
    }
  }

  /**
   * The families the listening picked, but one the person just changed by hand.
   *
   * @param family The family changed.
   * @returns The others.
   */
  private listenedBut(family: FamilyId): FamilyId[] {
    return this.taste().familiesFromListening.filter(other => other !== family);
  }

  private updateTaste(change: Partial<Taste>): void {
    this.taste.update(taste => ({ ...taste, ...change }));
    this.storage.write('local', STORAGE_KEYS.taste, this.taste());
  }

  private loadTaste(): Taste {
    const value = this.storage.read('local', STORAGE_KEYS.taste);
    if (!isRecord(value)) {
      return NO_TASTE;
    }
    const mode = value['mode'];
    const decades: unknown[] = Array.isArray(value['decades']) ? value['decades'] : [];
    const genres = genresOf(value['genres']);
    // A taste stored with Spotify before the page kept where its families came from may hold the listening's: each
    // family taken whole counts as from the listening, so it starts no radio and goes when the person disconnects.
    const listened =
      'familiesFromListening' in value || mode !== 'spotify' ? value['familiesFromListening'] : Object.keys(genres);
    return {
      mode: mode === 'spotify' || mode === 'atlas' ? mode : undefined,
      genres,
      // A taste stored before the mark existed counts as set when it has genres.
      genresSet: value['genresSet'] === true || Object.keys(genres).length > 0,
      familiesFromListening: familiesFromListeningOf(listened, genres),
      artists: stringsOf(value['artists']).slice(0, MAX_ARTISTS),
      decades: decades.filter(isDecade),
      lyrics: stringsOf(value['lyrics']).filter(isLyrics),
      returning: value['returning'] === true,
    };
  }

  private loadMoods(): Readonly<Record<MoodStep, MoodLevels>> {
    const value = this.storage.read('session', STORAGE_KEYS.moods);
    return isRecord(value)
      ? { feel: levelsOf(value['feel']), goal: levelsOf(value['goal']) }
      : { feel: NO_MOODS, goal: NO_MOODS };
  }
}
