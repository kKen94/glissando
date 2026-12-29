import { Injectable, computed, inject, signal } from '@angular/core';

import { CLIENT_ID_PATTERN, SHARED_KEY_PARAMETER, STORAGE_KEYS } from '@constants';
import { isRecord } from '@helpers';
import type { StoredKey } from '@models';

import { BrowserService } from './browser.service';
import { StorageService } from './storage.service';

/**
 * The person's Spotify key: the Client ID of the app they created in Spotify's dashboard, or of a friend's app that
 * lists them among its users. The page has no key of its own: Spotify gives one per developer, for five users.
 */
@Injectable({ providedIn: 'root' })
export class SpotifyKeyService {
  private readonly storage = inject(StorageService);
  private readonly browser = inject(BrowserService);
  private readonly stored = signal<StoredKey | undefined>(this.load());

  /** The Client ID, if the person has saved one. */
  readonly clientId = computed(() => this.stored()?.clientId);

  /** Whether the key came from a friend's link. */
  readonly shared = computed(() => this.stored()?.shared ?? false);

  /** The address Spotify sends people back to after the sign-in: the page's root, the app's "Redirect URI". */
  redirectUri(): string {
    return this.browser.root();
  }

  /** The link that gives the key to a friend, once the owner has added the friend's email in the dashboard. */
  shareLink(): string | undefined {
    const clientId = this.clientId();
    return clientId === undefined ? undefined : `${this.redirectUri()}#${SHARED_KEY_PARAMETER}=${clientId}`;
  }

  /**
   * Saves a Client ID the person pasted or typed. Spaces, inside it too, are ignored: a copy often brings some.
   *
   * @param text The Client ID.
   * @returns Whether it looked like a Client ID and was saved.
   */
  save(text: string): boolean {
    const clientId = text.replace(/\s+/g, '');
    if (!CLIENT_ID_PATTERN.test(clientId)) {
      return false;
    }
    this.keep({ clientId, shared: false });
    return true;
  }

  /** Forgets the key. */
  forget(): void {
    this.stored.set(undefined);
    this.storage.remove('local', STORAGE_KEYS.key);
  }

  /**
   * Takes the key from a friend's link, `…/#key=<client id>`, and removes it from the address so it is not shared
   * again by mistake. Runs before the first screen, and when the link is opened where the page already is.
   *
   * @returns Whether the address had a key, good or broken.
   */
  takeSharedKey(): boolean {
    const address = this.browser.address();
    const clientId = new URLSearchParams(address.hash.slice(1)).get(SHARED_KEY_PARAMETER);
    if (clientId === null) {
      return false;
    }
    if (CLIENT_ID_PATTERN.test(clientId)) {
      this.keep({ clientId, shared: true });
    }
    address.hash = '';
    this.browser.replaceAddress(address.href);
    return true;
  }

  private keep(key: StoredKey): void {
    this.stored.set(key);
    this.storage.write('local', STORAGE_KEYS.key, key);
  }

  private load(): StoredKey | undefined {
    const value = this.storage.read('local', STORAGE_KEYS.key);
    return isRecord(value) && typeof value['clientId'] === 'string' && CLIENT_ID_PATTERN.test(value['clientId'])
      ? { clientId: value['clientId'], shared: value['shared'] === true }
      : undefined;
  }
}
