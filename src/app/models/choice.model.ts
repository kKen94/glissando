/** Something a person can pick on a screen: its value, and its name as a translation key. */
export interface Choice<T> {
  readonly id: T;
  readonly name: string;
}
