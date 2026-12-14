/** A Client ID, and whether it came from someone else's link rather than from the person's own app. */
export interface StoredKey {
  readonly clientId: string;
  readonly shared: boolean;
}
