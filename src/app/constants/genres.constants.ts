/**
 * The genres a person can pick, in families: a family first, then its exact genres, or all of them. Each genre is its
 * own translation key, so a choice is stored as the keys picked.
 */
export const GENRE_FAMILIES = [
  {
    id: 'pop',
    name: 'genres.family.pop',
    styles: [
      'genres.style.dancePop',
      'genres.style.synthpop',
      'genres.style.indiePop',
      'genres.style.dreamPop',
      'genres.style.artPop',
      'genres.style.kPop',
      'genres.style.italoDisco',
    ],
  },
  {
    id: 'rock',
    name: 'genres.family.rock',
    styles: [
      'genres.style.classicRock',
      'genres.style.alternativeRock',
      'genres.style.indieRock',
      'genres.style.hardRock',
      'genres.style.punkRock',
      'genres.style.grunge',
      'genres.style.postRock',
      'genres.style.progressiveRock',
    ],
  },
  {
    id: 'hiphop',
    name: 'genres.family.hiphop',
    styles: [
      'genres.style.rap',
      'genres.style.trap',
      'genres.style.boomBap',
      'genres.style.consciousHipHop',
      'genres.style.drill',
      'genres.style.lofiHipHop',
    ],
  },
  {
    id: 'electronic',
    name: 'genres.family.electronic',
    styles: [
      'genres.style.house',
      'genres.style.techno',
      'genres.style.ambient',
      'genres.style.drumAndBass',
      'genres.style.synthwave',
      'genres.style.tripHop',
      'genres.style.downtempo',
      'genres.style.dubstep',
    ],
  },
  {
    id: 'soul',
    name: 'genres.family.soul',
    styles: [
      'genres.style.soul',
      'genres.style.rnb',
      'genres.style.neoSoul',
      'genres.style.funk',
      'genres.style.gospel',
      'genres.style.disco',
    ],
  },
  {
    id: 'songwriters',
    name: 'genres.family.songwriters',
    styles: [
      'genres.style.italianSongwriters',
      'genres.style.chanson',
      'genres.style.folk',
      'genres.style.indieFolk',
      'genres.style.americana',
      'genres.style.acoustic',
    ],
  },
  {
    id: 'jazz',
    name: 'genres.family.jazz',
    styles: [
      'genres.style.swing',
      'genres.style.bebop',
      'genres.style.coolJazz',
      'genres.style.jazzFusion',
      'genres.style.vocalJazz',
      'genres.style.bossaNova',
      'genres.style.smoothJazz',
    ],
  },
  {
    id: 'classical',
    name: 'genres.family.classical',
    styles: [
      'genres.style.baroque',
      'genres.style.romantic',
      'genres.style.opera',
      'genres.style.piano',
      'genres.style.minimalism',
      'genres.style.contemporary',
    ],
  },
  {
    id: 'metal',
    name: 'genres.family.metal',
    styles: [
      'genres.style.heavyMetal',
      'genres.style.thrashMetal',
      'genres.style.metalcore',
      'genres.style.doomMetal',
      'genres.style.nuMetal',
      'genres.style.blackMetal',
      'genres.style.powerMetal',
    ],
  },
  {
    id: 'latin',
    name: 'genres.family.latin',
    styles: [
      'genres.style.reggaeton',
      'genres.style.salsa',
      'genres.style.bachata',
      'genres.style.cumbia',
      'genres.style.latinPop',
      'genres.style.flamenco',
    ],
  },
  {
    id: 'reggae',
    name: 'genres.family.reggae',
    styles: ['genres.style.rootsReggae', 'genres.style.dub', 'genres.style.ska', 'genres.style.dancehall'],
  },
  {
    id: 'blues',
    name: 'genres.family.blues',
    styles: [
      'genres.style.blues',
      'genres.style.deltaBlues',
      'genres.style.country',
      'genres.style.bluegrass',
      'genres.style.southernRock',
    ],
  },
  {
    id: 'soundtracks',
    name: 'genres.family.soundtracks',
    styles: ['genres.style.film', 'genres.style.videoGames', 'genres.style.musicals', 'genres.style.tvSeries'],
  },
] as const;

/** One family of {@link GENRE_FAMILIES}. */
type GenreFamily = (typeof GENRE_FAMILIES)[number];

/** The id of a family, such as `rock`. */
export type FamilyId = GenreFamily['id'];

/** One exact genre, as its translation key. */
export type GenreStyle = GenreFamily['styles'][number];

/** What a person picked in one family: all of it, or some of its genres. */
export type FamilyChoice = 'all' | readonly GenreStyle[];

/** What a person picked, by family; a family left out was not picked. */
export type GenreChoice = Readonly<Partial<Record<FamilyId, FamilyChoice>>>;

/**
 * Narrows any string to a family id.
 *
 * @param value A stored value.
 * @returns Whether it is the id of one of {@link GENRE_FAMILIES}.
 */
export const isFamilyId = (value: unknown): value is FamilyId => GENRE_FAMILIES.some(family => family.id === value);

/**
 * Narrows any string to a genre of a family.
 *
 * @param family The family.
 * @param value A stored value.
 * @returns Whether it is one of the family's genres.
 */
export const isStyleOf = (family: FamilyId, value: unknown): value is GenreStyle =>
  GENRE_FAMILIES.some(candidate => candidate.id === family && candidate.styles.some(style => style === value));
