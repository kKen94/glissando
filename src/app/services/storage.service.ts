import { DOCUMENT, Injectable, inject } from '@angular/core';

/** Local storage lasts across visits; session storage until the tab closes. */
export type StorageArea = 'local' | 'session';

/**
 * Narrows a value read from storage to an object, before its fields are checked one by one.
 *
 * @param value Any value.
 * @returns Whether it is a plain object.
 */
export const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Narrows a value read from storage to a list of strings.
 *
 * @param value Any value.
 * @returns The strings it holds, or none when it is not a list.
 */
export const stringsOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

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
