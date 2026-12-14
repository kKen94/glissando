/** A short message at the bottom of the screen, with an undo when the action it reports can be taken back. */
export interface Toast {
  /** The message, as a translation key. */
  readonly text: string;
  readonly params?: Readonly<Record<string, string | number>>;
  readonly undo?: () => void;
}
