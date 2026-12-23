import { ALTERNATE_VERSION_WORDS, SONG_SECONDS, SOUND_FEATURES, SUICIDE_TITLE } from '@constants';
import type { FeaturesRow, OpenRecording, RecordingMetadata, SoundFeatures } from '@models';

/**
 * Whether a title names another version of a song, by a word of {@link ALTERNATE_VERSION_WORDS} in brackets or after a
 * dash: "Albachiara (Live)" and "Gli anni - Karaoke Version" are, "Live and Let Die" and "Albachiara - 2011 Remaster"
 * are not.
 *
 * @param title A title.
 * @returns True for another version.
 */
export const isAlternate = (title: string): boolean => {
  // The group always takes part in a match, if only as an empty text.
  const parts = [...title.matchAll(/[([{]([^)\]}]*)[)\]}]/g)].map(match => match[1] as string);
  const afterDash = /\s[-–]\s(.*)$/s.exec(title)?.[1];
  return [...parts, afterDash ?? ''].some(part => {
    const words = ` ${part.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
    return ALTERNATE_VERSION_WORDS.some(word => words.includes(` ${word} `));
  });
};

/**
 * Whether a song is as long as a song: an intro or a whole concert is not. A length nobody knows passes.
 *
 * @param lengthMs The length in milliseconds, or null.
 * @returns True when the length fits {@link SONG_SECONDS}.
 */
export const isSongLength = (lengthMs: number | null): boolean =>
  lengthMs === null || (lengthMs >= SONG_SECONDS.min * 1000 && lengthMs <= SONG_SECONDS.max * 1000);

/**
 * Whether a title is one of the special titles of MusicBrainz, wholly in square brackets, which name no song:
 * "[silence]", "[untitled]" and "[encore break 1]" are, "Caruso [Remix]" and "[Intro] Song" are not.
 *
 * @param title A title.
 * @returns True for a special title.
 */
export const isSpecialTitle = (title: string): boolean => /^\s*\[[^\]]*\]\s*$/.test(title);

/**
 * Whether a title names suicide, by {@link SUICIDE_TITLE}: "Suicide Blonde" and "Make Me Wanna Die" do, "I Don't Wanna
 * Die" does not.
 *
 * @param title A title.
 * @returns True for a title the page does not show.
 */
export const namesSuicide = (title: string): boolean => SUICIDE_TITLE.test(title);

/**
 * A recording from the details ListenBrainz gives of it. Its year stays unknown: ListenBrainz names one release of the
 * recording, often a reissue or a compilation decades after the song, and a wrong year would favour the wrong songs
 * for the decades a person prefers, while an unknown one favours none.
 *
 * @param mbid Its MusicBrainz id.
 * @param metadata The details.
 * @returns The recording, or null without a title or an artist.
 */
export const recordingOf = (mbid: string, metadata: RecordingMetadata): OpenRecording | null => {
  const title = metadata.recording?.name ?? '';
  const first = metadata.artist?.artists?.[0];
  const artist = metadata.artist?.name ?? first?.name ?? '';
  if (title === '' || artist === '' || first?.artist_mbid === undefined) {
    return null;
  }
  return {
    mbid,
    title,
    artist,
    artistMbid: first.artist_mbid,
    area: first.area ?? '',
    year: null,
    lengthMs: metadata.recording?.length ?? null,
    isrcs: metadata.recording?.isrcs ?? [],
  };
};

/**
 * The middle value of a list: half the values are below it, half above.
 *
 * @param values Numbers, at least one.
 * @returns The median.
 */
export const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle] as number;
  return sorted.length % 2 === 1 ? upper : ((sorted[middle - 1] as number) + upper) / 2;
};

/**
 * The sound of a song from the rows ReccoBeats gives for it: one code often names many uploads of the same recording,
 * whose numbers differ a little, so each feature is their median.
 *
 * @param rows The rows of the song.
 * @returns The features, or null when no row has them all.
 */
export const soundOf = (rows: readonly FeaturesRow[]): SoundFeatures | null => {
  const whole = rows.filter(row => SOUND_FEATURES.every(feature => typeof row[feature] === 'number'));
  if (whole.length === 0) {
    return null;
  }
  const value = (feature: (typeof SOUND_FEATURES)[number]): number => median(whole.map(row => row[feature] as number));
  return {
    valence: value('valence'),
    energy: value('energy'),
    danceability: value('danceability'),
    acousticness: value('acousticness'),
    instrumentalness: value('instrumentalness'),
    speechiness: value('speechiness'),
    mode: value('mode') >= 0.5 ? 1 : 0,
  };
};
