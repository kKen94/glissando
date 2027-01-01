import type { PickedMood } from './picked-mood.model';

/** A short message at the bottom of the screen, with an undo when the action it reports can be taken back. */
export interface Toast {
  /** The message, as a translation key. */
  readonly text: string;
  /** The face that goes in the message, where its text has `{{face}}`. */
  readonly face?: Pick<PickedMood, 'id' | 'name'>;
  readonly undo?: () => void;
}
