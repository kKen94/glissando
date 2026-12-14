import { DOCUMENT, Injectable, inject } from '@angular/core';

/**
 * The few things of the browser the page needs outside Angular: its address, leaving it for Spotify's sign-in, and
 * the cryptography of that sign-in. In one place, so the rest of the page can be tested without a real browser.
 */
@Injectable({ providedIn: 'root' })
export class BrowserService {
  private readonly document = inject(DOCUMENT);

  /** The page's own address, query and fragment included. */
  address(): URL {
    return new URL(this.document.location.href);
  }

  /** The page's root, from `<base href>`: `https://kken94.github.io/glissando/` once published. */
  root(): string {
    return new URL('./', this.document.baseURI).href;
  }

  /**
   * Leaves the page for another address, as a link would.
   *
   * @param url The address.
   */
  leave(url: string): void {
    this.document.location.assign(url);
  }

  /**
   * Changes the address shown, without loading anything and without a new history entry.
   *
   * @param url The new address, absolute or relative to the page.
   */
  replaceAddress(url: string): void {
    this.document.defaultView?.history.replaceState(null, '', url);
  }

  /**
   * Random bytes from the browser's cryptographic generator.
   *
   * @param length How many bytes.
   * @returns The bytes.
   */
  randomBytes(length: number): Uint8Array {
    return this.crypto().getRandomValues(new Uint8Array(length));
  }

  /**
   * The SHA-256 digest of a text, as PKCE asks for it.
   *
   * @param text The text, encoded as UTF-8.
   * @returns The 32 bytes of the digest.
   */
  async sha256(text: string): Promise<Uint8Array> {
    return new Uint8Array(await this.crypto().subtle.digest('SHA-256', new TextEncoder().encode(text)));
  }

  private crypto(): Crypto {
    const crypto = this.document.defaultView?.crypto;
    if (!crypto) {
      throw new Error('This browser has no Web Crypto.');
    }
    return crypto;
  }
}
