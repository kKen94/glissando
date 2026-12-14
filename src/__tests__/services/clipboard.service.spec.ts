import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ClipboardService } from '@services';

const useClipboard = (clipboard: Partial<Clipboard> | undefined): void => {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: clipboard });
};

describe('Given the clipboard', () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  it('Then a text is copied and read back', async () => {
    expect.assertions(3);

    const writeText = vi.fn().mockResolvedValue(undefined);
    useClipboard({ writeText, readText: vi.fn().mockResolvedValue('pasted') });
    const clipboard = TestBed.inject(ClipboardService);

    expect(await clipboard.copy('text')).toBe(true);
    expect(writeText).toHaveBeenCalledWith('text');
    expect(await clipboard.paste()).toBe('pasted');
  });

  it('Then a refusal of the browser is reported, never thrown', async () => {
    expect.assertions(2);

    useClipboard({
      writeText: vi.fn().mockRejectedValue(new Error('denied')),
      readText: vi.fn().mockRejectedValue(new Error('denied')),
    });
    const clipboard = TestBed.inject(ClipboardService);

    expect(await clipboard.copy('text')).toBe(false);
    expect(await clipboard.paste()).toBeUndefined();
  });

  it('Then a browser without a clipboard copies nothing and pastes nothing', async () => {
    expect.assertions(2);

    useClipboard(undefined);
    const clipboard = TestBed.inject(ClipboardService);

    expect(await clipboard.copy('text')).toBe(false);
    expect(await clipboard.paste()).toBeUndefined();
  });
});
