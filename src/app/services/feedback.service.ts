import { Injectable, computed, inject, signal } from '@angular/core';

import { MOODS, STORAGE_KEYS } from '@constants';
import { isRecord, storedFaces, stringsOf } from '@helpers';
import type { Feedback } from '@models';

import { StorageService } from './storage.service';

/**
 * What the person taught: the next playlists prefer the songs with a 👍, leave out those changed with a 👎, and take
 * those whose face they corrected where that face belongs. Remembered in this browser only.
 */
@Injectable({ providedIn: 'root' })
export class FeedbackService {
  private readonly storage = inject(StorageService);
  private readonly feedback = signal<Feedback>(this.load());

  /** The songs liked. */
  readonly liked = computed<ReadonlySet<string>>(() => new Set(this.feedback().liked));

  /** The songs changed for another one. */
  readonly changed = computed<ReadonlySet<string>>(() => new Set(this.feedback().changed));

  /** The faces the person gave to songs, by their place in {@link MOODS}. */
  readonly faces = computed<ReadonlyMap<string, number>>(
    () =>
      new Map(Object.entries(this.feedback().faces).map(([key, id]) => [key, MOODS.findIndex(mood => mood.id === id)])),
  );

  /**
   * Likes a song, or takes the like back.
   *
   * @param key The song's key.
   * @returns Whether the song is liked now.
   */
  toggleLike(key: string): boolean {
    const liked = this.feedback().liked.includes(key);
    this.update({
      liked: liked ? this.feedback().liked.filter(other => other !== key) : [...this.feedback().liked, key],
    });
    return !liked;
  }

  /**
   * Remembers that a song was changed for another one: it is not liked anymore, and it stays out of the next lists.
   *
   * @param key The song's key.
   * @returns Whether it was liked, so that taking the change back gives the like back.
   */
  change(key: string): boolean {
    const { liked, changed } = this.feedback();
    this.update({
      liked: liked.filter(other => other !== key),
      changed: changed.includes(key) ? changed : [...changed, key],
    });
    return liked.includes(key);
  }

  /**
   * Takes a change back, as its undo does: the song comes back to the lists, liked again if it was.
   *
   * @param key The song's key.
   * @param liked Whether it was liked before the change, as {@link change} said.
   */
  unchange(key: string, liked: boolean): void {
    const feedback = this.feedback();
    this.update({
      liked: liked ? [...feedback.liked.filter(other => other !== key), key] : feedback.liked,
      changed: feedback.changed.filter(other => other !== key),
    });
  }

  /**
   * Gives a song the face the person feels, or takes it back.
   *
   * @param key The song's key.
   * @param face The face, by its place in {@link MOODS}; undefined for the one the page finds.
   * @returns The face it had from the person before, which an undo gives back.
   */
  correct(key: string, face: number | undefined): number | undefined {
    const before = this.faces().get(key);
    const others = Object.entries(this.feedback().faces).filter(([other]) => other !== key);
    const id = face === undefined ? undefined : MOODS[face]?.id;
    this.update({ faces: Object.fromEntries(id === undefined ? others : [...others, [key, id]]) });
    return before;
  }

  private update(change: Partial<Feedback>): void {
    this.feedback.update(feedback => ({ ...feedback, ...change }));
    this.storage.write('local', STORAGE_KEYS.feedback, this.feedback());
  }

  private load(): Feedback {
    const value = this.storage.read('local', STORAGE_KEYS.feedback);
    return isRecord(value)
      ? { liked: stringsOf(value['liked']), changed: stringsOf(value['changed']), faces: storedFaces(value['faces']) }
      : { liked: [], changed: [], faces: {} };
  }
}
