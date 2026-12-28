/**
 * Opens a sheet over the page: as a modal dialog, or by its attribute in a browser without modal dialogs. Its title
 * takes the focus, as the title of a screen does: the browser would give it to the close button, which on an iPhone
 * shows a ring even when the sheet is opened with a finger.
 *
 * @param dialog - The sheet.
 */
export const openSheet = (dialog: HTMLDialogElement): void => {
  if (typeof dialog.showModal === 'function') {
    dialog.showModal();
  } else {
    dialog.setAttribute('open', '');
  }
  dialog.querySelector('h2')?.focus();
};

/**
 * Closes a sheet opened with {@link openSheet}.
 *
 * @param dialog - The sheet.
 */
export const closeSheet = (dialog: HTMLDialogElement): void => {
  if (typeof dialog.close === 'function') {
    dialog.close();
  } else {
    dialog.removeAttribute('open');
  }
};

/**
 * Closes a sheet when a tap lands on its dimmed backdrop, outside its body: pressed and let go there. A text selection
 * dragged from the body onto the backdrop ends with a click on the sheet too, and leaves it open.
 *
 * @param event - The click.
 * @param dialog - The sheet.
 * @param pressed - Where the press that ended in the click started.
 */
export const closeSheetOnBackdrop = (
  event: MouseEvent,
  dialog: HTMLDialogElement,
  pressed: EventTarget | null,
): void => {
  if (event.target === dialog && pressed === dialog) {
    closeSheet(dialog);
  }
};
