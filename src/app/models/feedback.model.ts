/** The songs a person liked and the ones they changed, by song key. */
export interface Feedback {
  readonly liked: readonly string[];
  readonly changed: readonly string[];
}
