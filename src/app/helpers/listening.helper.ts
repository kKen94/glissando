import { FAMILY_HINT, GENRE_FAMILIES, GENRE_WORDS, LIKED_WEIGHT, TOP_LIMIT } from '@constants';
import type { AtlasSong, Familiarity, FamilyId, ListenedTrack, ListeningTaste, SpotifyListening } from '@models';

import { comparableName } from './atlas.helper';

/** A text in lower case, without accents, any sign but `&` written as a space, with a space at each end. */
const spacedWords = (text: string): string =>
  ` ${text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}&]+/gu, ' ')
    .trim()} `;

/**
 * The families a genre of Spotify names, in the order of the families: "southern rock" names rock and blues.
 *
 * @param genre A genre as Spotify writes it.
 * @returns The families; none for a genre that names no family, such as "indie italiano".
 */
export const familiesOfGenre = (genre: string): FamilyId[] => {
  const words = spacedWords(genre);
  return GENRE_FAMILIES.map(family => family.id).filter(id =>
    GENRE_WORDS[id].some(word => words.includes(` ${word} `)),
  );
};

/**
 * How much one of a person's most played counts: 1 for the first, a fiftieth less for each one after it, and never
 * nothing, however far down it is.
 *
 * @param rank Its place, from 0.
 * @returns A weight between 1 and 1/50.
 */
export const rankWeight = (rank: number): number =>
  (TOP_LIMIT - Math.min(Math.max(rank, 0), TOP_LIMIT - 1)) / TOP_LIMIT;

/**
 * A title reduced to the song itself, to compare a song of the atlas with one of Spotify: what stands in brackets
 * goes, then what follows a dash between spaces, so "Creep - Remastered 2009" and "Creep" compare alike, and so do
 * "Exit Music (For a Film)" and "Exit Music". A title made only of brackets keeps them.
 *
 * @param title A title.
 * @returns The comparable form.
 */
export const comparableTitle = (title: string): string => {
  const bare = comparableName(title.replace(/[([{][^)\]}]*[)\]}]/g, ' ').replace(/\s+[-–]\s+.*$/s, ''));
  return bare === '' ? comparableName(title) : bare;
};

/**
 * A song as the page compares it across sources: its comparable title and one artist, so the same song from Spotify
 * and from the open data meet even when they write it differently.
 *
 * @param title The title.
 * @param artist One artist.
 * @returns The pair, such as `creep|radiohead`.
 */
export const trackPair = (title: string, artist: string): string =>
  `${comparableTitle(title)}|${comparableName(artist)}`;

/**
 * How a person knows a song from their own listening.
 *
 * @param song The song.
 * @param taste What their listening says; undefined when the page has not read it.
 * @returns Whether they play or like the song itself, or only its artist; undefined when neither.
 */
export const familiarityOf = (
  song: Pick<AtlasSong, 'title' | 'artist'>,
  taste: ListeningTaste | undefined,
): Familiarity | undefined => {
  if (taste?.songs.has(trackPair(song.title, song.artist))) {
    return 'song';
  }
  return taste?.artists.has(comparableName(song.artist)) ? 'artist' : undefined;
};

/**
 * What a person's listening says, for the atlas: the artists they play or like, with how much, the songs they play or
 * like, and the families all of it points to. Each of the most played counts by its place and adds up over
 * the periods, and each liked song counts {@link LIKED_WEIGHT}; an artist's families come from Spotify's genres when it
 * gives any, and from the atlas, each family once; a song has those of its artists in the atlas.
 *
 * @param listening What Spotify said: the most played of each period and the liked songs.
 * @param familiesOf The families the atlas gives an artist, by name.
 * @returns The taste; its families are empty when none of the listening is known to the page.
 */
export const listeningOf = (
  listening: SpotifyListening,
  familiesOf: (artist: string) => readonly FamilyId[],
): ListeningTaste => {
  const weights = new Map<FamilyId, number>();
  const add = (families: readonly FamilyId[], weight: number): void => {
    for (const family of new Set(families)) {
      weights.set(family, (weights.get(family) ?? 0) + weight);
    }
  };
  const artists = new Map<string, number>();
  const play = (artist: string, weight: number): void => {
    const name = comparableName(artist);
    if (name !== '') {
      artists.set(name, (artists.get(name) ?? 0) + weight);
    }
  };
  for (const period of listening.artists) {
    period.forEach((artist, rank) => {
      play(artist.name, rankWeight(rank));
      add([...artist.genres.flatMap(familiesOfGenre), ...familiesOf(artist.name)], rankWeight(rank));
    });
  }
  const listened = new Set<string>();
  const meet = (track: ListenedTrack, weight: number): void => {
    track.artists.forEach(artist => {
      play(artist, weight);
      if (comparableName(artist) !== '') {
        listened.add(trackPair(track.title, artist));
      }
    });
    add(track.artists.flatMap(familiesOf), weight);
  };
  for (const period of listening.tracks) {
    period.forEach((track, rank) => meet(track, rankWeight(rank)));
  }
  listening.liked.forEach(track => meet(track, LIKED_WEIGHT));

  const total = [...weights.values()].reduce((sum, weight) => sum + weight, 0);
  const order = GENRE_FAMILIES.map(family => family.id);
  const families = [...weights]
    .filter(([, weight]) => weight / total >= FAMILY_HINT.minShare)
    .sort(([a, x], [b, y]) => y - x || order.indexOf(a) - order.indexOf(b))
    .slice(0, FAMILY_HINT.max)
    .map(([family]) => family);
  return { artists, songs: listened, families };
};
