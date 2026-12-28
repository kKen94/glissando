import { DOCUMENT, Injectable, inject } from '@angular/core';

import { SERVICE_WORKER_URL } from '@constants';

import { MediaService } from './media.service';

/**
 * The page run as an app, from an icon of its own. A service worker keeps a copy of the page and of its songs on the
 * device, so the app opens at once and makes playlists without a network (ADR 0008). In a browser's tab nothing is kept:
 * a person who comes once downloads only what they use.
 */
@Injectable({ providedIn: 'root' })
export class InstalledAppService {
  private readonly document = inject(DOCUMENT);
  private readonly media = inject(MediaService);

  /**
   * Starts the service worker that keeps the copy, when the page runs as an app.
   *
   * @returns When the browser has taken it or refused it: without it, the app opens from the network as the page does.
   */
  async keepCopy(): Promise<void> {
    if (!this.isApp()) {
      return;
    }
    try {
      await this.document.defaultView?.navigator.serviceWorker.register(SERVICE_WORKER_URL);
    } catch {
      // A browser with no service workers, or one that refuses this one.
    }
  }

  /** Whether the page runs as an app. An iPhone says it in its own way for an icon added before there was a manifest. */
  private isApp(): boolean {
    const navigator = this.document.defaultView?.navigator;
    return this.media.standalone() || (!!navigator && 'standalone' in navigator && navigator.standalone === true);
  }
}
