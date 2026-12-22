import {
  CALM_LIMIT,
  MOODS,
  MOOD_CONFIDENCE,
  SOUND_FACES,
  SOUND_HOLDS,
  SOUND_SIGMA,
  SPOKEN_LIMIT,
  TOP_LEVEL,
  WORDS_SURE,
  WORDS_UNDERSTOOD,
  WORDS_WEIGHT,
  WORDS_WIN,
} from '@constants';
import type { Language, Lyrics, MoodLevels, SoundFace, SoundFeatures, SoundReading } from '@models';

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/** How a face's modifiers move its score: the features that raise it, those that lower it, and the key. */
const modifier = (face: SoundFace, sound: SoundFeatures): number => {
  const quiet = Math.max(sound.acousticness, sound.instrumentalness);
  const plus = face.plus ?? {};
  const minus = face.minus ?? {};
  const raised =
    face.base +
    (plus.danceability ?? 0) * sound.danceability +
    (plus.acousticness ?? 0) * sound.acousticness +
    (plus.instrumentalness ?? 0) * sound.instrumentalness +
    (plus.quiet ?? 0) * quiet;
  const lowered =
    (1 - (minus.acousticness ?? 0) * sound.acousticness) * (1 - (minus.instrumentalness ?? 0) * sound.instrumentalness);
  const key = face.mode === undefined || sound.mode === face.mode.prefers ? 1 : face.mode.otherwise;
  return raised * lowered * key;
};

/**
 * What the sound says of each face. A face scores 1 at its home on the map of valence and energy and less farther away,
 * the modifiers move the score, and the level is `4 × score − 0.5`, kept under the face's cap. Example: "Gli anni" by
 * 883, pleasant and lively, gets power 2.5 and joy 1.1 from its sound alone.
 *
 * @param sound The features of the sound.
 * @returns A level per face, null for wonder, which the sound cannot tell; and the energy.
 */
export const soundReading = (sound: SoundFeatures): SoundReading => {
  const spoken = sound.speechiness > SPOKEN_LIMIT ? 0.5 : 1;
  return {
    levels: SOUND_FACES.map(face => {
      if (face.home === null) {
        return null;
      }
      const [valence, energy] = face.home;
      const distance = (sound.valence - valence) ** 2 + (sound.energy - energy) ** 2;
      const score = Math.exp(-distance / (2 * SOUND_SIGMA ** 2)) * modifier(face, sound);
      return clamp(4 * score - 0.5, 0, face.cap) * spoken;
    }),
    energy: sound.energy,
  };
};

/**
 * How much the reading of the words can be trusted, from 0 to 1: how sure the reader was, and whether the person reads
 * the language of the words.
 *
 * @param confidence How sure the reader was: 0 not at all, 1 fairly, 2 sure.
 * @param lyrics The language of the words.
 * @param language The language of the page.
 * @returns The trust.
 */
export const wordsTrust = (confidence: number, lyrics: Lyrics | null, language: Language): number => {
  const understood =
    lyrics === language ? WORDS_UNDERSTOOD.own : lyrics === 'en' ? WORDS_UNDERSTOOD.english : WORDS_UNDERSTOOD.other;
  return clamp(confidence / 2, 0, 1) * understood;
};

/**
 * The mood of a song from its sound and its words. Each face moves from the sound toward the words by the weight of the
 * words times the trust, and joy and power less when the words would lower them ({@link SOUND_HOLDS}); when the words
 * are sure and far from the sound, the faces that live in the words stay within 1 of them; down and peace cannot be high
 * in an excited song. A face the sound cannot tell, wonder, comes from the words alone, as much as they are trusted.
 * Example: a song with a cheerful sound and sad, sure words comes out sad.
 *
 * @param sound What the sound says.
 * @param words The levels the words express, or null when nobody read them.
 * @param trust How much the words can be trusted, from 0 to 1.
 * @returns A level per face, from 0 to 3.
 */
export const fusedLevels = (sound: SoundReading, words: MoodLevels | null, trust: number): number[] =>
  MOODS.map((mood, face) => {
    const heard = sound.levels[face] ?? null;
    const said = words?.[face];
    let level: number;
    if (said === undefined || trust === 0) {
      level = heard ?? 0;
    } else if (heard === null) {
      level = said * trust;
    } else {
      const holds = said < heard && (SOUND_HOLDS.faces as readonly string[]).includes(mood.id);
      level = heard + (holds ? SOUND_HOLDS.weight : WORDS_WEIGHT) * trust * (said - heard);
      if ((WORDS_WIN as readonly string[]).includes(mood.id) && trust >= WORDS_SURE && Math.abs(said - heard) >= 2) {
        level = clamp(level, said - 1, said + 1);
      }
    }
    if (mood.id === 'down' || mood.id === 'peace') {
      level = Math.min(level, CALM_LIMIT[mood.id] + TOP_LEVEL * (1 - sound.energy));
    }
    return clamp(level, 0, TOP_LEVEL);
  });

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
