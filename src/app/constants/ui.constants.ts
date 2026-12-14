/** How long a message stays: longer when it offers an undo, so there is time to reach the button. */
export const TOAST_DURATION_MS = { plain: 2_600, undoable: 5_000 } as const;

/** How long a copy button says "Copied". */
export const COPIED_MS = 1_600;
