/**
 * A recording found in open data, ListenBrainz and MusicBrainz: never anything read from Spotify, so it may go to the
 * open services. Example: "Gli anni" by 883, with its MusicBrainz id and its ISRC.
 */
export interface OpenRecording {
  /** Its MusicBrainz id. */
  readonly mbid: string;
  readonly title: string;
  /** The artists as MusicBrainz credits them, such as "Max Pezzali & Nek". */
  readonly artist: string;
  /** The MusicBrainz id of the first artist credited. */
  readonly artistMbid: string;
  /** The country of the first artist, as MusicBrainz names it, such as "Italy"; '' when unknown. */
  readonly area: string;
  /**
   * The year it came out; null when unknown. The page leaves it unknown, since ListenBrainz names one release of a
   * recording, often a reissue; the atlas script keeps that release's year, and its merge takes the earlier of it and
   * the first release MusicBrainz knows of the recording.
   */
  readonly year: number | null;
  /** Its length in milliseconds; null when unknown. */
  readonly lengthMs: number | null;
  /** The international codes of the recording, when MusicBrainz has them. */
  readonly isrcs: readonly string[];
}
