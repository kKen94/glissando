import { describe, expect, it, vi } from 'vitest';

import { closeSheet, closeSheetOnBackdrop, openSheet } from '@helpers';

/** A sheet as a browser without modal dialogs has it: an element that only has its open attribute. */
const plainDialog = (): HTMLDialogElement => {
  const dialog = document.createElement('dialog');
  Object.assign(dialog, { showModal: undefined, close: undefined });
  return dialog;
};

describe('Given a sheet', () => {
  describe('When the browser has no modal dialogs', () => {
    it('Then the sheet opens and closes by its attribute', () => {
      expect.assertions(2);

      const dialog = plainDialog();
      openSheet(dialog);
      expect(dialog.hasAttribute('open')).toBe(true);
      closeSheet(dialog);
      expect(dialog.hasAttribute('open')).toBe(false);
    });
  });

  describe('When the browser has modal dialogs', () => {
    it('Then the sheet opens and closes as one', () => {
      expect.assertions(2);

      const showModal = vi.fn();
      const close = vi.fn();
      const dialog = Object.assign(document.createElement('dialog'), { showModal, close });
      openSheet(dialog);
      closeSheet(dialog);

      expect(showModal).toHaveBeenCalledOnce();
      expect(close).toHaveBeenCalledOnce();
    });
  });

  it('Then its title takes the focus, not the close button', () => {
    expect.assertions(1);

    const dialog = plainDialog();
    const title = document.createElement('h2');
    title.tabIndex = -1;
    dialog.append(document.createElement('button'), title);
    document.body.append(dialog);
    openSheet(dialog);
    const focused = document.activeElement;
    dialog.remove();

    expect(focused).toBe(title);
  });

  it('Then a tap on the backdrop closes it, and a tap inside it, or a selection dragged out of it, does not', () => {
    expect.assertions(3);

    const dialog = plainDialog();
    const body = document.createElement('p');
    dialog.append(body);
    let pressed: EventTarget | null = null;
    dialog.addEventListener('pointerdown', event => (pressed = event.target));
    dialog.addEventListener('click', event => closeSheetOnBackdrop(event, dialog, pressed));
    const tapOn = (element: HTMLElement): void => {
      element.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      element.click();
    };
    openSheet(dialog);

    tapOn(body);
    expect(dialog.hasAttribute('open')).toBe(true);
    // A selection pressed in the body and let go on the backdrop: the browser sends its click to the sheet.
    body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    dialog.click();
    expect(dialog.hasAttribute('open')).toBe(true);
    tapOn(dialog);
    expect(dialog.hasAttribute('open')).toBe(false);
  });
});
