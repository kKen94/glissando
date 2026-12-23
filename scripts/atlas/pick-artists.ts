/**
 * The choices of the script that builds the atlas about its artists, with no network: who they are, and their genres.
 */
import {
  AREA_LANGUAGES,
  ATLAS_PLAN,
  FAMILY_TAGS,
  GENRE_FAMILIES,
  SONGWRITER_STYLE,
  STYLE_KEY_PREFIX,
  STYLE_OTHER_NAMES,
  STYLE_TAGS,
  WIKIDATA_STYLES,
} from '@constants';
import type { FamilyId, GenreStyle, Lyrics } from '@models';

import type { ArtistSources, ArtistTag, SeedArtist } from './atlas-build.model';

/**
 * Whether a tag holds a genre's tag as whole words, as "gothic metal" holds "metal" and "pop rock" holds "rock"; a hyphen
 * counts as a space, so "hip-hop" holds "hip hop".
 */
const holds = (tag: string, genre: string): boolean =>
  ` ${tag.replaceAll('-', ' ')} `.includes(` ${genre.replaceAll('-', ' ')} `);

/** Whether a tag ends with a genre's tag, the word that says what it is: "jazz rap" is rap, "nu jazz" is jazz. */
const endsWith = (tag: string, genre: string): boolean =>
  ` ${tag.replaceAll('-', ' ')}`.endsWith(` ${genre.replaceAll('-', ' ')}`);

/** Whether a name has a Latin letter, or no letter at all. */
export const isLatin = (name: string): boolean => /\p{Script=Latin}/u.test(name) || !/\p{L}/u.test(name);

/** Every name a genre goes by among the tags of MusicBrainz; none for the one only Wikidata tells. */
export const namesOfStyle = (style: GenreStyle): string[] =>
  style === `${STYLE_KEY_PREFIX}${WIKIDATA_STYLES.series}`
    ? []
    : [...(STYLE_TAGS[style] ?? []), ...(STYLE_OTHER_NAMES[style] ?? [])];

/**
 * The families and genres of an artist, from the tags people gave it on MusicBrainz: a tag counts when it was given at
 * least a share of the times of the artist's most given tag. A name of a genre gives the genre and its family; a tag
 * that holds a family's tag or one of its genres' tags gives the family, as "gothic metal" gives metal. The family most
 * people mean comes first; a tag that only starts with a family counts half for it, as "jazz rap" is rap.
 *
 * @param tags The artist's tags, with how many people gave each.
 * @returns Its families, the main one first, and its genres, such as rock and hardRock for Queen; none when no tag
 *   matches.
 */
export const genresOfTags = (tags: readonly ArtistTag[]): Pick<SeedArtist, 'families' | 'styles'> => {
  const most = Math.max(0, ...tags.map(tag => tag.count));
  const kept = new Map(
    tags
      .filter(tag => tag.count > 0 && tag.count >= most * ATLAS_PLAN.artistTagShare)
      .map(tag => [tag.tag.toLowerCase(), tag.count]),
  );
  const found = GENRE_FAMILIES.flatMap(family => {
    const own = family.styles.filter(style => namesOfStyle(style).some(name => kept.has(name)));
    const names = [FAMILY_TAGS[family.id], ...family.styles.flatMap(style => STYLE_TAGS[style] ?? [])];
    const others = own.flatMap(namesOfStyle);
    const weight = [...kept].reduce((sum, [tag, count]) => {
      if (others.includes(tag) || names.some(name => endsWith(tag, name))) {
        return sum + count;
      }
      return names.some(name => holds(tag, name)) ? sum + count / 2 : sum;
    }, 0);
    return weight > 0
      ? [{ id: family.id, weight, styles: own.map(style => style.slice(STYLE_KEY_PREFIX.length)) }]
      : [];
  });
  return {
    families: [...found].sort((a, b) => b.weight - a.weight).map(({ id }) => id),
    styles: found.flatMap(({ styles }) => styles),
  };
};

/** How many times each value is there, the most frequent first. */
const frequent = <T>(values: readonly T[]): [T, number][] => {
  const counts = new Map<T, number>();
  values.forEach(value => counts.set(value, (counts.get(value) ?? 0) + 1));
  return [...counts].sort((a, b) => b[1] - a[1]);
};

/**
 * The families and genres of an artist nobody gave one, from those of the artists people listen to with it: see
 * `ATLAS_PLAN.untagged`.
 *
 * @param near The families and genres of its neighbours, the closest first.
 * @returns Its families and genres; none with too few neighbours that have a genre.
 */
export const genresOfNeighbours = (
  near: readonly Pick<SeedArtist, 'families' | 'styles'>[],
): Pick<SeedArtist, 'families' | 'styles'> => {
  const { looked, least, share, taken } = ATLAS_PLAN.untagged;
  const known = near.filter(({ families }) => families.length > 0).slice(0, looked);
  if (known.length < least) {
    return { families: [], styles: [] };
  }
  const shared = <T>(values: readonly [T, number][]): T[] =>
    values
      .filter(([, count]) => count >= known.length * share)
      .slice(0, taken)
      .map(([value]) => value);
  const families = frequent(known.flatMap(artist => artist.families));
  const common = shared(families);
  return {
    families: common.length > 0 ? common : families.slice(0, 1).map(([family]) => family),
    styles: shared(frequent(known.flatMap(artist => artist.styles))),
  };
};

/**
 * The artists the atlas takes songs from, by how much people listen to them: see `ATLAS_PLAN.artists`.
 *
 * @param italianIds The MusicBrainz ids of the Italian artists of Wikidata.
 * @param listens How many times ListenBrainz counted the songs of each artist, by id.
 * @returns The ids of the artists, the Italian ones first, each list by listens.
 */
export const heardArtists = (italianIds: ReadonlySet<string>, listens: Readonly<Record<string, number>>): string[] => {
  const { italianListens, otherListens } = ATLAS_PLAN.artists;
  const ranked = Object.entries(listens).sort((a, b) => b[1] - a[1]);
  const heard = (italian: boolean, least: number): string[] =>
    ranked.filter(([mbid, count]) => italianIds.has(mbid) === italian && count >= least).map(([mbid]) => mbid);
  return [...heard(true, italianListens), ...heard(false, otherListens)];
};

/** Whether an artist has one of the tags that leave it out: see `ATLAS_PLAN.leftOut`. */
const staysOut = (tags: readonly ArtistTag[]): boolean =>
  tags.some(({ tag, count }) => count > 0 && ATLAS_PLAN.leftOut.tags.some(name => name === tag.toLowerCase()));

/** The genres of an artist: from its tags, or from its neighbours when nobody gave it one. */
const genresOf = (mbid: string, { known, neighbours }: ArtistSources): Pick<SeedArtist, 'families' | 'styles'> => {
  const tagged = genresOfTags(known[mbid]?.tags ?? []);
  return tagged.families.length > 0
    ? tagged
    : genresOfNeighbours((neighbours[mbid] ?? []).map(other => genresOfTags(known[other]?.tags ?? [])));
};

/**
 * The artists with their genres: from their tags, or from their neighbours when nobody gave them one. An Italian one who
 * writes its songs, by its tags or by Wikidata, is a songwriter too, and one who mostly scores TV series has their
 * genre. An artist ListenBrainz does not know is left out, and so is one with no genre, unless it is Italian: those are
 * few, and a reader tells their genre. One whose music is about suicide or hate is left out too.
 *
 * @param mbids The ids of the artists, from {@link heardArtists}.
 * @param sources What the script knows of them.
 * @param rare Whether they come only for one of their genres.
 * @returns The artists.
 */
export const seedArtists = (mbids: readonly string[], sources: ArtistSources, rare = false): SeedArtist[] =>
  mbids.flatMap(mbid => {
    const artist = sources.known[mbid];
    // "Various Artists" and "[unknown]" are names of MusicBrainz for no artist.
    if (
      artist === undefined ||
      artist === null ||
      /^\[|^various artists$/i.test(artist.name) ||
      staysOut(artist.tags)
    ) {
      return [];
    }
    // Wikidata names the Italian artists: an area MusicBrainz gives as a city, or none, does not say otherwise.
    const language: Lyrics | undefined = AREA_LANGUAGES[artist.area ?? ''];
    const italian = language === 'it' || (language === undefined && sources.italian.has(mbid));
    const { families: tagged, styles: exact } = genresOf(mbid, sources);
    const writes = italian && (sources.songwriters.has(mbid) || exact.includes(SONGWRITER_STYLE));
    const scores = sources.composers.has(mbid);
    const families: FamilyId[] = [
      ...new Set([...tagged, ...(writes ? ['songwriters' as const] : []), ...(scores ? ['soundtracks' as const] : [])]),
    ];
    const styles = [
      ...new Set([
        ...exact,
        ...(writes ? [WIKIDATA_STYLES.songwriters] : []),
        ...(scores ? [WIKIDATA_STYLES.series] : []),
      ]),
    ];
    return families.length > 0 || italian
      ? [{ mbid, name: artist.name, italian, families, styles, listens: sources.listens[mbid] ?? 0, rare }]
      : [];
  });

/**
 * The artists that come for their genre: the most listened ones people tagged with it, until each exact genre has as many
 * as `ATLAS_PLAN.artists.genre` says, the poorest genre first, since an artist may have several.
 *
 * @param artists The artists already chosen, with their genres.
 * @param tagged For each exact genre, the ids of the artists people tagged with it.
 * @param sources What the script knows of those.
 * @returns The artists to add, each once.
 */
export const rareArtists = (
  artists: readonly SeedArtist[],
  tagged: Readonly<Record<string, readonly string[]>>,
  sources: ArtistSources,
): SeedArtist[] => {
  const plan = ATLAS_PLAN.artists.genre;
  const taken = new Set(artists.map(({ mbid }) => mbid));
  const added: SeedArtist[] = [];
  const have = (style: string, own: readonly SeedArtist[]): number =>
    own.filter(({ styles }) => styles.includes(style)).length;
  const poorest = Object.keys(tagged).sort((a, b) => have(a, artists) - have(b, artists));
  for (const style of poorest) {
    const more = seedArtists(tagged[style] ?? [], sources, true)
      .filter(artist => !taken.has(artist.mbid) && artist.listens >= plan.listens && artist.styles.includes(style))
      .sort((a, b) => b.listens - a.listens)
      .slice(0, Math.max(0, plan.artists - have(style, artists) - have(style, added)));
    more.forEach(({ mbid }) => taken.add(mbid));
    added.push(...more);
  }
  return added;
};
