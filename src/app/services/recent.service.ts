import { Injectable, inject } from '@angular/core';

import { PATH, STORAGE_KEYS } from '@constants';
import { storedLists } from '@helpers';
import type { RecentList } from '@models';

import { StorageService } from './storage.service';

/**
 * The songs of the last playlists: the next ones take them less often, also once the page is opened again. Remembered in
 * this browser only.
 */
@Injectable({ providedIn: 'root' })
export class RecentService {
  private readonly storage = inject(StorageService);
  private lists: readonly RecentList[] = storedLists(this.storage.read('local', STORAGE_KEYS.recent));

  /**
   * Keeps the songs of a playlist as the most recent ones, in place of what was kept of it: a new size or a song changed
   * leaves it with other songs.
   *
   * @param list The playlist.
   */
  keep(list: RecentList): void {
    const others = this.lists.filter(other => other.made !== list.made);
    this.update([list, ...others.slice(0, PATH.recent.length)]);
  }

  /**
   * The songs of the last playlists other than one, which does not count against itself while it is planned again.
   *
   * @param made When that playlist was made.
   * @returns The keys of the songs of each list, the most recent first.
   */
  besides(made: number): readonly (readonly string[])[] {
    return this.lists.filter(list => list.made !== made).map(list => list.songs);
  }

  /** Forgets the playlists chosen knowing the person's listening, once they disconnect Spotify. */
  forgetListening(): void {
    if (this.lists.some(list => list.listening)) {
      this.update(this.lists.filter(list => !list.listening));
    }
  }

  private update(lists: readonly RecentList[]): void {
    this.lists = lists;
    this.storage.write('local', STORAGE_KEYS.recent, lists);
  }
}
