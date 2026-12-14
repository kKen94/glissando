import { DOCUMENT, Injectable, inject } from '@angular/core';

import type { StorageArea } from '@models';

/**
 * The browser's storage, as JSON. A blocked, full or broken storage never stops the page: what cannot be read is
 * missing, and what cannot be written is only not remembered.
 */
@Injectable({ providedIn: 'root' })
export class StorageService {
  private readonly document = inject(DOCUMENT);

  /**
   * Reads a stored value.
   *
   * @param area Where it is stored.
   * @param key Its key.
   * @returns The value, unchecked: the caller narrows it; undefined when missing or unreadable.
   */
  read(area: StorageArea, key: string): unknown {
    try {
      const text = this.area(area)?.getItem(key);
      return typeof text === 'string' ? (JSON.parse(text) as unknown) : undefined;
    } catch {
      return undefined;
    }
  }

  /**
   * Stores a value.
   *
   * @param area Where to store it.
   * @param key Its key.
   * @param value Any value JSON can hold.
   */
  write(area: StorageArea, key: string, value: unknown): void {
    try {
      this.area(area)?.setItem(key, JSON.stringify(value));
    } catch {
      // A full or blocked storage only costs the memory of the value.
    }
  }

  /**
   * Forgets a value.
   *
   * @param area Where it is stored.
   * @param key Its key.
   */
  remove(area: StorageArea, key: string): void {
    try {
      this.area(area)?.removeItem(key);
    } catch {
      // Nothing to forget in a storage that cannot be reached.
    }
  }

  /** Some browsers throw on the mere access when storage is disabled: every caller is inside a try. */
  private area(area: StorageArea): Storage | undefined {
    const view = this.document.defaultView;
    return area === 'local' ? view?.localStorage : view?.sessionStorage;
  }
}
