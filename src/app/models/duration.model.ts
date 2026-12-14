/** A duration as a translation key and its values: "about 1 h 20 min". */
export interface Duration {
  readonly key: string;
  readonly params: Readonly<Record<string, number>>;
}
