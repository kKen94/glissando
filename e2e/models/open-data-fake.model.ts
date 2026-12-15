/** What the fake open services were asked, so a test can prove the live search ran. */
export interface OpenDataFake {
  /** How many times each part answered: the radios, the artist searches, the details of recordings, the sound. */
  readonly hits: Record<'radios' | 'artists' | 'metadata' | 'sound', number>;
  /** The services that answer with an error, as a service that is down: set before the playlist is made. */
  readonly down: Set<'ListenBrainz' | 'MusicBrainz' | 'ReccoBeats'>;
  /** The calls it does not know, which it answers with 501. */
  readonly unexpected: string[];
}
