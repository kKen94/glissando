import { CORRECTED_MOOD, MOODS, SAD_WORDS } from '@constants';
import type { AtlasSong, PathRequest, PathStop } from '@models';

import { songKey } from './atlas.helper';
import { missesStop, pathStops, stopLevels } from './mood-path.helper';
import { replacementFor } from './path.helper';
import { isRecord } from './storage.helper';

/**
 * A song as the person feels it, with the face they gave it: that face leads, and the others stay as shades. Nothing is
 * surer than what the person said, and it settles the words too: a song they call calm may take a calm stop, however
 * sad its words are.
 *
 * @param song The song.
 * @param face The face, by its place in {@link MOODS}.
 * @returns The song with its mood corrected; corrected twice with the same face, it does not change again.
 */
export const correctedSong = (song: AtlasSong, face: number): AtlasSong => {
  const top = Math.max(CORRECTED_MOOD.least, ...song.moods);
  return {
    ...song,
    moods: song.moods.map((level, other) => (other === face ? top : Math.min(level, top * CORRECTED_MOOD.shade))),
    confidence: 1,
    sadWords: SAD_WORDS.faces.some(sad => sad === face),
  };
};

/**
 * The songs a playlist is planned from, with those whose face the person corrected as they feel them.
 *
 * @param songs The songs.
 * @param faces The faces the person gave, by song key.
 * @returns The songs, in the same order.
 */
export const asFelt = (songs: readonly AtlasSong[], faces: ReadonlyMap<string, number>): readonly AtlasSong[] =>
  faces.size === 0
    ? songs
    : songs.map(song => {
        const face = faces.get(songKey(song));
        return face === undefined ? song : correctedSong(song, face);
      });

/**
 * What stands at a place of a list once the person gives its song a face: the same song when that face is one of its
 * stop's; otherwise the best song left for the stop, or the same one, as the nearest, with none left.
 *
 * @param request What the list was planned for.
 * @param pool The songs to choose from, as the person feels them.
 * @param list The list.
 * @param place The song's place.
 * @param face The face, by its place in {@link MOODS}.
 * @returns The song for that place.
 */
export const correctedStop = (
  request: PathRequest,
  pool: readonly AtlasSong[],
  list: readonly PathStop[],
  place: number,
  face: number,
): PathStop => {
  const stop = list[place] as PathStop;
  const song = correctedSong(stop.song, face);
  const levels = stopLevels(pathStops(request.feel, request.goal, request.size), stop.stop);
  const approximate = missesStop(song.moods, levels);
  return (approximate ? replacementFor(request, pool, list, place) : undefined) ?? { ...stop, song, approximate };
};

/**
 * The faces the person gave to songs, read back from storage.
 *
 * @param value A stored value.
 * @returns The id of the face by song key, without what is not a face.
 */
export const storedFaces = (value: unknown): Readonly<Record<string, string>> =>
  isRecord(value)
    ? Object.fromEntries(
        Object.entries(value).filter((entry): entry is [string, string] => MOODS.some(mood => mood.id === entry[1])),
      )
    : {};
