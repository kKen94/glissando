import { Injectable, computed, inject, signal } from '@angular/core';

import {
  type Decade,
  type FamilyChoice,
  type FamilyId,
  type Flow,
  GENRE_FAMILIES,
  type GenreChoice,
  type GenreStyle,
  type Lyrics,
  MAX_ARTISTS,
  MOODS,
  type Mode,
  type MoodLevels,
  NO_MOODS,
  STORAGE_KEYS,
  TOP_LEVEL,
  isDecade,
  isLyrics,
  isStyleOf,
} from '@constants';

import { SpotifyKeyService } from './spotify-key.service';
import { StorageService, isRecord, stringsOf } from './storage.service';

/** The two moods of a playlist: where the person is, and where they want to arrive. */
export type MoodStep = 'feel' | 'goal';

/** What the page remembers of a person across visits. */
interface Taste {
  readonly mode: Mode | undefined;
  readonly genres: GenreChoice;
  readonly artists: readonly string[];
  readonly decades: readonly Decade[];
  readonly lyrics: readonly Lyrics[];
  /** Whether they have made a playlist before: the next visit starts from the moods. */
  readonly returning: boolean;
}

const NO_TASTE: Taste = { mode: undefined, genres: {}, artists: [], decades: [], lyrics: [], returning: false };

const toggled = <T>(list: readonly T[], item: T): T[] =>
  list.includes(item) ? list.filter(other => other !== item) : [...list, item];

const levelsOf = (value: unknown): MoodLevels =>
  Array.isArray(value) &&
  value.length === MOODS.length &&
  value.every(level => Number.isInteger(level) && level >= 0 && level <= TOP_LEVEL)
    ? value.map(Number)
    : NO_MOODS;

const genresOf = (value: unknown): GenreChoice => {
  const genres: Partial<Record<FamilyId, FamilyChoice>> = {};
  if (isRecord(value)) {
    for (const family of GENRE_FAMILIES) {
      const choice = value[family.id];
      const styles = stringsOf(choice).filter(style => isStyleOf(family.id, style));
      if (choice === 'all') {
        genres[family.id] = 'all';
      } else if (styles.length > 0) {
        genres[family.id] = styles;
      }
    }
  }
  return genres;
};

/**
 * Where a person is on their way through the page: how they use it, their tastes, and the two moods of the playlist.
 * The tastes are remembered across visits; the moods only until the tab closes, enough to come back from Spotify.
 */
@Injectable({ providedIn: 'root' })
export class JourneyService {
  private readonly storage = inject(StorageService);
  private readonly key = inject(SpotifyKeyService);
  private readonly taste = signal<Taste>(this.loadTaste());
  private readonly moods = signal<Readonly<Record<MoodStep, MoodLevels>>>(this.loadMoods());
  // Read once per visit: a person who makes their first playlist keeps the dots of their first visit until it ends.
  private readonly returningVisit = signal(this.taste().returning);

  readonly mode = computed(() => this.taste().mode);
  readonly genres = computed(() => this.taste().genres);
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

  /**
   * Remembers how the person uses the page.
   *
   * @param mode With or without Spotify.
   */
  chooseMode(mode: Mode): void {
    this.updateTaste({ mode });
  }

  /**
   * Picks or drops a whole family of genres.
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
    this.updateTaste({ genres });
  }

  /**
   * Picks or drops one genre. Picking one in a family taken whole keeps only that genre.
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
    this.updateTaste({ genres });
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
    return {
      mode: mode === 'spotify' || mode === 'atlas' ? mode : undefined,
      genres: genresOf(value['genres']),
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
