import { type Decade, type Lyrics, isDecade, isLyrics } from './details.constants';
import { type FamilyId, isFamilyId } from './genres.constants';
import type { MoodLevels } from './moods.constants';

/** A song of the atlas: who it is, the mood of each face, and what a person can prefer it for. */
export interface AtlasSong {
  readonly title: string;
  readonly artist: string;
  /** One level per face, in the order of MOODS. */
  readonly moods: MoodLevels;
  readonly families: readonly FamilyId[];
  /** The decade it came out in; null before the 1960s, the first decade a person can pick. */
  readonly decade: Decade | null;
  /** The language of the lyrics; `none` for instrumental music, null for a language a person cannot pick. */
  readonly lyrics: Lyrics | null;
}

/**
 * The first atlas, made by hand for the 2026-12-11 prototype and the first tests on the published page: each song's
 * levels are a person's judgment, not a measure. The real atlas replaces it, built from open data by a script.
 *
 * One song per line: title | artist | the ten levels, from down to tension | families | decade | lyrics.
 */
const ROWS = [
  'Hurt|Johnny Cash|3200000000|blues|2000|en',
  'Everybody Hurts|R.E.M.|3201000000|rock|1990|en',
  'Black|Pearl Jam|2300000000|rock|1990|en',
  'Fade Into You|Mazzy Star|2000020000|rock,pop|1990|en',
  'Atmosphere|Joy Division|3000010001|rock|1980|en',
  "Il mare d'inverno|Loredana Bertè|2020000000|pop|1980|it",
  'Nutshell|Alice in Chains|3100000001|rock|1990|en',
  'Exit Music (For a Film)|Radiohead|2000000002|rock|1990|en',
  'Creep|Radiohead|2000000012|rock|1990|en',
  'Black Hole Sun|Soundgarden|2000010001|rock|1990|en',
  'Caruso|Lucio Dalla|0320000000|songwriters|1980|it',
  'Mad World|Gary Jules|2300000000|pop,soundtracks|2000|en',
  'Someone Like You|Adele|0321000000|pop|2010|en',
  'Tears in Heaven|Eric Clapton|0302000000|rock|1990|en',
  "Nothing Compares 2 U|Sinéad O'Connor|0310000000|pop|1990|en",
  'Hallelujah|Jeff Buckley|0200030000|rock,songwriters|1990|en',
  'Skinny Love|Bon Iver|0202000000|songwriters|2000|en',
  '4/3/1943|Lucio Dalla|0211000000|songwriters|1970|it',
  "La canzone dell'amore perduto|Fabrizio De André|0212000000|songwriters|1960|it",
  'Fix You|Coldplay|0202001000|rock,pop|2000|en',
  'Yesterday|The Beatles|0230000000|pop,rock|1960|en',
  'The Night We Met|Lord Huron|0220010000|songwriters|2010|en',
  'Notte prima degli esami|Antonello Venditti|0031000000|songwriters|1980|it',
  'Gli anni|883|0030000100|pop|1990|it',
  "Summer of '69|Bryan Adams|0020000210|rock|1980|en",
  'Wish You Were Here|Pink Floyd|0130000000|rock|1970|en',
  'In My Life|The Beatles|0032000000|pop,rock|1960|en',
  'Les Feuilles mortes|Yves Montand|0131000000|songwriters||fr',
  'Piazza Grande|Lucio Dalla|0021100000|songwriters|1970|it',
  'La donna cannone|Francesco De Gregori|0022010000|songwriters|1980|it',
  'Time After Time|Cyndi Lauper|0022000000|pop|1980|en',
  'Albachiara|Vasco Rossi|0021000100|rock|1970|it',
  'Prospettiva Nevski|Franco Battiato|0020020000|songwriters|1980|it',
  'La cura|Franco Battiato|0003010000|songwriters|1990|it',
  "Almeno tu nell'universo|Mia Martini|0003001000|pop|1980|it",
  'Il cielo in una stanza|Mina|0003010000|pop|1960|it',
  'Your Song|Elton John|0003000100|pop|1970|en',
  'La Vie en rose|Édith Piaf|0013000000|songwriters||fr',
  'Make You Feel My Love|Adele|0103000000|pop|2000|en',
  "Can't Help Falling in Love|Elvis Presley|0003100000|pop,rock|1960|en",
  'Something|The Beatles|0003000000|rock|1960|en',
  'Harvest Moon|Neil Young|0012200000|songwriters|1990|en',
  'Perfect|Ed Sheeran|0003000100|pop|2010|en',
  'Gymnopédie No. 1|Erik Satie|0100300000|classical||none',
  'Clair de lune|Claude Debussy|0000311000|classical||none',
  'Experience|Ludovico Einaudi|0000212000|classical|2010|none',
  'Nuvole bianche|Ludovico Einaudi|0010300000|classical|2000|none',
  'Holocene|Bon Iver|0100220000|songwriters|2010|en',
  'Weightless|Marconi Union|0000310000|electronic|2010|none',
  'Banana Pancakes|Jack Johnson|0001300100|songwriters|2000|en',
  'Pink Moon|Nick Drake|0110200000|songwriters|1970|en',
  'River Flows in You|Yiruma|0001300000|classical|2000|none',
  'Sunday Morning|The Velvet Underground|0020200000|rock|1960|en',
  'Teardrop|Massive Attack|0000030001|electronic|1990|en',
  'Hoppípolla|Sigur Rós|0000023000|rock|2000|',
  'Svefn-g-englar|Sigur Rós|0000130000|rock|1990|',
  'Avril 14th|Aphex Twin|0000220000|electronic|2000|none',
  'Spiegel im Spiegel|Arvo Pärt|0000230000|classical|1970|none',
  'Space Song|Beach House|0010030000|pop|2010|en',
  'E ti vengo a cercare|Franco Battiato|0001030000|songwriters|1980|it',
  'Breathe (In the Air)|Pink Floyd|0000220000|rock|1970|en',
  'Time|Hans Zimmer|0000023000|soundtracks|2010|none',
  'Midnight City|M83|0000012200|electronic,pop|2010|en',
  'Bohemian Rhapsody|Queen|0000003011|rock|1970|en',
  'Life on Mars?|David Bowie|0010003000|rock|1970|en',
  'What a Wonderful World|Louis Armstrong|0002102000|jazz|1960|en',
  'Starman|David Bowie|0000002200|rock|1970|en',
  'Viva la Vida|Coldplay|0000002020|pop,rock|2000|en',
  'Clocks|Coldplay|0000012001|rock,pop|2000|en',
  'Happy|Pharrell Williams|0000000310|pop,soul|2010|en',
  'Walking on Sunshine|Katrina and the Waves|0000000320|pop|1980|en',
  "Don't Stop Me Now|Queen|0000000320|rock|1970|en",
  'Mr. Blue Sky|Electric Light Orchestra|0000001300|rock|1970|en',
  'Azzurro|Adriano Celentano|0020000200|pop|1960|it',
  "L'estate addosso|Jovanotti|0020000200|pop|2010|it",
  'Sarà perché ti amo|Ricchi e Poveri|0001000300|pop|1980|it',
  'Dancing Queen|ABBA|0010000300|pop|1970|en',
  'September|Earth, Wind & Fire|0010000300|soul|1970|en',
  'Here Comes the Sun|The Beatles|0000200200|rock,pop|1960|en',
  'Centro di gravità permanente|Franco Battiato|0000001210|songwriters,pop|1980|it',
  'Eye of the Tiger|Survivor|0000000031|rock|1980|en',
  'Lose Yourself|Eminem|0000000032|hiphop|2000|en',
  'We Will Rock You|Queen|0000000030|rock|1970|en',
  'Thunderstruck|AC/DC|0000000131|rock|1990|en',
  'Seven Nation Army|The White Stripes|0000000032|rock|2000|en',
  "Can't Hold Us|Macklemore & Ryan Lewis|0000000230|hiphop|2010|en",
  'Run Boy Run|Woodkid|0000001022|pop|2010|en',
  'Vita spericolata|Vasco Rossi|0000000220|rock|1980|it',
  'Zitti e buoni|Måneskin|0000000032|rock|2020|it',
  'Smells Like Teen Spirit|Nirvana|0000000023|rock|1990|en',
  'Killing in the Name|Rage Against the Machine|0000000033|rock,metal|1990|en',
  'Paranoid Android|Radiohead|0100010003|rock|1990|en',
  'Bad Guy|Billie Eilish|0000000012|pop|2010|en',
  'In the Air Tonight|Phil Collins|1000000003|pop,rock|1980|en',
  'Psycho Killer|Talking Heads|0000000003|rock|1970|en',
  'Bring Me to Life|Evanescence|0000000023|rock,metal|2000|en',
  'Sweet Dreams (Are Made of This)|Eurythmics|0000010002|pop,electronic|1980|en',
  'Toxicity|System of a Down|0000000023|metal|2000|en',
  'Gli spari sopra|Vasco Rossi|0000000022|rock|1990|it',
  'Bailando|Enrique Iglesias|0000000310|latin|2010|es',
  'Vivir mi vida|Marc Anthony|0000000310|latin|2010|es',
  'Obsesión|Aventura|0012000000|latin|2000|es',
  'Gracias a la vida|Mercedes Sosa|0012001000|latin,songwriters|1970|es',
  'Three Little Birds|Bob Marley & The Wailers|0000200200|reggae|1970|en',
  'Redemption Song|Bob Marley & The Wailers|0011000010|reggae|1980|en',
  'Is This Love|Bob Marley & The Wailers|0002000100|reggae|1970|en',
  'So What|Miles Davis|0000210000|jazz||none',
  'Feeling Good|Nina Simone|0000001020|jazz,soul|1960|en',
  'The Girl from Ipanema|Stan Getz|0001200000|jazz|1960|',
  "Ain't No Sunshine|Bill Withers|0210000000|soul|1970|en",
  'Lean on Me|Bill Withers|0002000100|soul|1970|en',
  'Respect|Aretha Franklin|0000000220|soul|1960|en',
  "(Sittin' On) The Dock of the Bay|Otis Redding|0020100000|soul|1960|en",
  'Alright|Kendrick Lamar|0000000120|hiphop|2010|en',
  'The Thrill Is Gone|B.B. King|1200000000|blues|1960|en',
  'Take Me Home, Country Roads|John Denver|0020000100|blues,songwriters|1970|en',
  'Enter Sandman|Metallica|0000000022|metal|1990|en',
  'Nothing Else Matters|Metallica|0111000000|metal|1990|en',
  'One More Time|Daft Punk|0000000300|electronic|2000|en',
  'Porcelain|Moby|0010020000|electronic|1990|en',
  "Comptine d'un autre été, l'après-midi|Yann Tiersen|0021000000|soundtracks,classical|2000|none",
  'Now We Are Free|Hans Zimmer|0000022000|soundtracks|2000|',
] as const;

const toDecade = (text: string): Decade | null => {
  const year = Number(text);
  return isDecade(year) ? year : null;
};

const toSong = (row: string): AtlasSong => {
  const [title = '', artist = '', levels = '', families = '', decade = '', lyrics = ''] = row.split('|');
  return {
    title,
    artist,
    moods: [...levels].map(Number),
    families: families.split(',').filter(isFamilyId),
    decade: toDecade(decade),
    lyrics: isLyrics(lyrics) ? lyrics : null,
  };
};

/** The songs a playlist is made from, until the real atlas. */
export const ATLAS: readonly AtlasSong[] = ROWS.map(toSong);

/**
 * The key a song is remembered by, for a like or a change.
 *
 * @param song The song.
 * @returns Its title and artist, which together name one song of the atlas.
 */
export const songKey = (song: Pick<AtlasSong, 'title' | 'artist'>): string => `${song.title} — ${song.artist}`;

/**
 * A name reduced to its letters and digits, without accents or case, to compare names written in different ways:
 * "Sigur Rós" and "sigur ros" are the same artist.
 *
 * @param name A name.
 * @returns The comparable form.
 */
export const comparableName = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
