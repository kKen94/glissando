import {
  FELT_LEVELS,
  MOOD_CONFIDENCE,
  SAD_SONGS,
  SOUND_FEATURES,
  SOUND_LEVELS,
  SOUND_SHARE,
  TOP_LEVEL,
} from '@constants';
import type { MoodLevels, SoundFeatures } from '@models';

const onScale = (level: number): number => Math.min(TOP_LEVEL, Math.max(0, level));

/**
 * The mood of a song from its sound alone: see {@link SOUND_LEVELS}.
 *
 * @param sound The features of the sound.
 * @returns A level per face, from 0 to 3.
 */
export const soundLevels = (sound: SoundFeatures): number[] =>
  SOUND_LEVELS.map(([start, ...numbers]) =>
    onScale(SOUND_FEATURES.reduce((level, feature, at) => level + (numbers[at] as number) * sound[feature], start)),
  );

/**
 * The mood of a song: what listeners feel with it, see {@link FELT_LEVELS}, and a little of what its sound says, see
 * {@link SOUND_SHARE}.
 *
 * @param sound The features of the sound.
 * @param felt How strongly listeners feel each face, from 0 to 3, or null when nobody estimated it.
 * @returns A level per face, from 0 to 3.
 */
export const songLevels = (sound: SoundFeatures, felt: MoodLevels | null): number[] => {
  const heard = soundLevels(sound);
  return felt === null
    ? heard
    : FELT_LEVELS.map(
        ([start, each], face) =>
          SOUND_SHARE * (heard[face] as number) + (1 - SOUND_SHARE) * onScale(start + each * (felt[face] as number)),
      );
};

/**
 * Whether listeners feel a song as sad: see {@link SAD_SONGS}.
 *
 * @param felt How strongly they feel each face, from 0 to 3.
 * @returns True when they do.
 */
export const isSadSong = (felt: MoodLevels): boolean => {
  const strongest = (faces: readonly number[]): number => Math.max(...faces.map(face => felt[face] as number));
  const sadness = strongest(SAD_SONGS.faces);
  return sadness >= SAD_SONGS.level && sadness >= strongest(SAD_SONGS.against);
};

/**
 * How sure the mood of a song is, from 0 to 1: see {@link MOOD_CONFIDENCE}.
 *
 * @param known How well the reader who estimated it knew the song, from 0 to 2, or null when nobody did.
 * @returns The confidence.
 */
export const moodConfidence = (known: number | null): number =>
  known === null ? MOOD_CONFIDENCE.sound : (MOOD_CONFIDENCE.felt[known] ?? MOOD_CONFIDENCE.sound);
