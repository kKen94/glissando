import { Injectable } from '@angular/core';

import {
  ATLAS,
  type AtlasSong,
  type Decade,
  type FamilyId,
  type Lyrics,
  MOODS,
  type MoodLevels,
  comparableName,
  songKey,
} from '@constants';

/** What a person prefers: each one makes a song closer, none of them rules a song out. */
export interface PathPreferences {
  readonly families: ReadonlySet<FamilyId>;
  readonly decades: ReadonlySet<Decade>;
  readonly lyrics: ReadonlySet<Lyrics>;
  readonly artists: readonly string[];
  /** Songs liked before, by key. */
  readonly liked: ReadonlySet<string>;
  /** Songs changed before, by key: these stay out. */
  readonly avoided: ReadonlySet<string>;
}

/** A playlist to plan: from one mood to the other, in so many songs. */
export interface PathRequest {
  readonly feel: MoodLevels;
  readonly goal: MoodLevels;
  readonly size: number;
  readonly preferences: PathPreferences;
}

/**
 * How much each preference brings a song closer: its distance is multiplied by these. A song by the artist of the song
 * before moves away instead, so one artist does not fill the list. The floor keeps preferences working when a song
 * sits exactly on the path. First values, to be tuned on real playlists.
 */
const WEIGHTS = {
  family: 0.75,
  decade: 0.85,
  lyrics: 0.85,
  artist: 0.7,
  liked: 0.85,
  sameArtistInARow: 1.3,
  floor: 0.5,
} as const;

/** A typed artist matches from three characters on, so a single letter does not match everyone. */
const MIN_ARTIST_TEXT = 3;

/**
 * The first algorithm: a straight line from the mood of the start to the mood of the arrival, one stop per song, and
 * at each stop the nearest song not used yet. Each face is a dimension, so "nearest" is the distance between the
 * song's ten levels and the stop's.
 */
@Injectable({ providedIn: 'root' })
export class PathService {
  /**
   * Plans a playlist.
   *
   * @param request The moods, the size and the preferences.
   * @param songs The songs to choose from.
   * @returns The songs in order; fewer than asked when there are not enough songs.
   */
  plan(request: PathRequest, songs: readonly AtlasSong[] = ATLAS): AtlasSong[] {
    const chosen: AtlasSong[] = [];
    for (let index = 0; index < request.size; index += 1) {
      const next = this.nearest(request, index, songs, chosen);
      if (!next) {
        break;
      }
      chosen.push(next);
    }
    return chosen;
  }

  /**
   * Finds another song for one stop of a playlist, when the person changes it.
   *
   * @param request The moods, the size and the preferences.
   * @param list The playlist now: none of its songs is chosen again.
   * @param index The stop.
   * @param songs The songs to choose from.
   * @returns The new song, or undefined when none is left.
   */
  replacement(
    request: PathRequest,
    list: readonly AtlasSong[],
    index: number,
    songs: readonly AtlasSong[] = ATLAS,
  ): AtlasSong | undefined {
    return this.nearest(request, index, songs, list, list[index - 1]);
  }

  /**
   * Where a stop is: the levels of the start, moved toward the arrival by the stop's share of the way.
   *
   * @param request The moods and the size.
   * @param index The stop, from 0.
   * @returns Ten levels, possibly between two whole levels.
   */
  stop(request: Pick<PathRequest, 'feel' | 'goal' | 'size'>, index: number): number[] {
    return this.stopFaces(request, index).map(face => face.level);
  }

  /**
   * The face a stop is about: the strongest of its levels, shown next to its song. On a tie, the face earlier in
   * the order of the moods.
   *
   * @param request The moods and the size.
   * @param index The stop, from 0.
   * @returns The face's emoji.
   */
  face(request: Pick<PathRequest, 'feel' | 'goal' | 'size'>, index: number): string {
    return this.stopFaces(request, index).reduce((best, face) => (face.level > best.level ? face : best)).emoji;
  }

  /** Each face of a stop with its level. */
  private stopFaces(
    request: Pick<PathRequest, 'feel' | 'goal' | 'size'>,
    index: number,
  ): { emoji: string; level: number }[] {
    const share = request.size <= 1 ? 1 : index / (request.size - 1);
    return MOODS.map((mood, face) => {
      const from = request.feel[face] ?? 0;
      return { emoji: mood.emoji, level: from + ((request.goal[face] ?? 0) - from) * share };
    });
  }

  private nearest(
    request: PathRequest,
    index: number,
    songs: readonly AtlasSong[],
    used: readonly AtlasSong[],
    previous: AtlasSong | undefined = used.at(-1),
  ): AtlasSong | undefined {
    const stop = this.stop(request, index);
    const taken = new Set(used.map(songKey));
    let best: AtlasSong | undefined;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const song of songs) {
      const key = songKey(song);
      if (taken.has(key) || request.preferences.avoided.has(key)) {
        continue;
      }
      const score = this.score(song, stop, request.preferences, previous);
      if (score < bestScore) {
        best = song;
        bestScore = score;
      }
    }
    return best;
  }

  private score(song: AtlasSong, stop: readonly number[], preferences: PathPreferences, previous?: AtlasSong): number {
    const distance = Math.sqrt(stop.reduce((sum, level, face) => sum + ((song.moods[face] ?? 0) - level) ** 2, 0));
    const artist = comparableName(song.artist);
    const factors = [
      song.families.some(family => preferences.families.has(family)) ? WEIGHTS.family : 1,
      song.decade !== null && preferences.decades.has(song.decade) ? WEIGHTS.decade : 1,
      song.lyrics !== null && preferences.lyrics.has(song.lyrics) ? WEIGHTS.lyrics : 1,
      preferences.artists.some(typed => {
        const wanted = comparableName(typed);
        return wanted.length >= MIN_ARTIST_TEXT && artist.includes(wanted);
      })
        ? WEIGHTS.artist
        : 1,
      preferences.liked.has(songKey(song)) ? WEIGHTS.liked : 1,
      previous?.artist === song.artist ? WEIGHTS.sameArtistInARow : 1,
    ];
    return factors.reduce((product, factor) => product * factor, distance + WEIGHTS.floor);
  }
}
