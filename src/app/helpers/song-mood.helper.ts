import {
  MOOD_CONFIDENCE,
  SOUND_FEATURES,
  SOUND_LEVELS,
  TOP_LEVEL,
  WORDS_FOREIGN,
  WORDS_LEVELS,
  WORDS_TRUST,
} from '@constants';
import type { Language, Lyrics, MoodLevels, SoundFeatures } from '@models';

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
 * How much the reading of the words can be trusted, from 0 to 1: how sure the reader was, and whether the person reads
 * the language of the words.
 *
 * @param confidence How sure the reader was: 0 not at all, 1 fairly, 2 sure.
 * @param lyrics The language of the words.
 * @param language The language of the page.
 * @returns The trust.
 */
export const wordsTrust = (confidence: number, lyrics: Lyrics | null, language: Language): number =>
  (WORDS_TRUST[confidence] ?? 0) * (lyrics === language || lyrics === 'en' ? 1 : WORDS_FOREIGN);

/**
 * The mood of a song from its sound and its words: from the sound alone toward what the two say together, see
 * {@link WORDS_LEVELS}, as far as the words are trusted.
 *
 * @param sound The features of the sound.
 * @param words The levels the words express, or null when nobody read them.
 * @param trust How much the words can be trusted, from 0 to 1.
 * @returns A level per face, from 0 to 3.
 */
export const songLevels = (sound: SoundFeatures, words: MoodLevels | null, trust: number): number[] => {
  const heard = soundLevels(sound);
  if (words === null) {
    return heard;
  }
  return WORDS_LEVELS.map(([start, own, valence, energy], face) => {
    // The three lists have a level for each face, so the place of one is the place of the others.
    const said = onScale(start + own * (words[face] as number) + valence * sound.valence + energy * sound.energy);
    return (heard[face] as number) + trust * (said - (heard[face] as number));
  });
};

/**
 * How sure the mood of a song is, from 0 to 1: the sound alone is the least sure, music with no words a little more, and
 * read words add as much as they are trusted.
 *
 * @param trust The trust in the words, 0 when nobody read them.
 * @param instrumental Whether the song has no words.
 * @returns The confidence.
 */
export const moodConfidence = (trust: number, instrumental: boolean): number => {
  if (instrumental) {
    return MOOD_CONFIDENCE.instrumental;
  }
  return trust === 0 ? MOOD_CONFIDENCE.sound : MOOD_CONFIDENCE.read + (1 - MOOD_CONFIDENCE.read) * trust;
};
