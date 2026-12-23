/** The songs a person liked, the ones they changed and the faces they gave, by song key. */
export interface Feedback {
  readonly liked: readonly string[];
  readonly changed: readonly string[];
  /** The id of the face the person gave a song in place of the one the page showed, such as `sadness`. */
  readonly faces: Readonly<Record<string, string>>;
}
