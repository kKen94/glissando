import { DOCUMENT, Injectable, inject } from '@angular/core';

/** Copy and paste. Browsers may refuse either, so each one says whether it worked and the screen offers a way out. */
@Injectable({ providedIn: 'root' })
export class ClipboardService {
  private readonly document = inject(DOCUMENT);

  /**
   * Copies a text.
   *
   * @param text The text.
   * @returns Whether it was copied.
   */
  async copy(text: string): Promise<boolean> {
    const clipboard = this.clipboard();
    if (!clipboard) {
      return false;
    }
    try {
      await clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Reads the text a person copied, after they asked to paste it.
   *
   * @returns The text, or undefined when the browser refuses or has none.
   */
  async paste(): Promise<string | undefined> {
    try {
      return await this.clipboard()?.readText();
    } catch {
      return undefined;
    }
  }

  private clipboard(): Clipboard | undefined {
    return this.document.defaultView?.navigator.clipboard;
  }
}
