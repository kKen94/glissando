/** A value to copy into Spotify's form: its field's name on that form, and the value. */
export interface FormValue {
  readonly field: string;
  readonly value: () => string;
  readonly automation: string;
}
