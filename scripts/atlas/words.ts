/**
 * The language of a song from its words: the readers do not see them, and tell the language of a song they do not know
 * from its title. Only the words the languages use most are looked at.
 */

/** Letters that are not Latin: Greek, Cyrillic, Arabic, Hebrew, Chinese, Japanese, Korean and others. */
const OTHER_LETTERS = /[^\p{Script=Latin}\P{L}]/gu;
/** A word, with its apostrophe, as "don't", "l'amore" or the Neapolitan "'o". */
const WORDS = /['’]?\p{L}+(?:['’]\p{L}+)*/gu;
/** Fewer words than these say nothing. */
const LEAST_WORDS = 12;
/** So many of the most used words of a language, at least: "na na na" is not Portuguese. */
const LEAST_KINDS = 4;
/** The least share of the words that must be the most used ones of a language. */
const LEAST_SHARE = 0.1;
/** A second language with more than this part of the first one's share leaves the language untold. */
const CLOSE = 0.85;

/**
 * The words each language uses most in songs, by its two letters. Those the page does not offer are here to be told apart
 * from the others: Portuguese looks like Spanish. Neapolitan counts as Italian.
 */
const COMMON: Readonly<Record<string, string>> = {
  it:
    'che di non mi il ti per sei più della sono una nel anche perché ho hai è lo come con del gli questo cosa alla quando ' +
    'tutto ma io tu noi ci si e dei delle nella al dal vita amore senza mai ancora tutti dove qui così poi già solo ogni ' +
    "quello questa fa c'è un la le se te da in a ha era sarà due quella sai voglio dentro niente sempre " +
    "nun 'o 'e 'a cchiù pecché ammore comme quanno chesta stu aggio vuó saje 'nu 'na st' cu ca pe' si' cha tutt' int'",
  en:
    "the and you i my to in it of me that is your on we for all be with but this what don't i'm it's no not are when just " +
    "know can you're like so if was up out do she he they have got get now love there can't i'll never one how from at by " +
    "her his i've we're ain't gonna wanna yeah a as been were would could will time let's where who them",
  es:
    'que de no y el en la me te mi tu lo un por con una se yo es los para si más como las quiero cuando pero sin del muy ' +
    'está estoy eres tengo al ya porque todo vida amor ser esta hay donde nada soy corazón a ti le qué así tú siempre ' +
    'él mí su sé hoy nunca este eso',
  fr:
    "je de la et le les pas que tu un à en des est dans une j'ai ne me c'est qui pour mon moi il on plus ma sur ce toi " +
    "nous comme t'es au avec si mais quand tout elle sans suis ça fait où te se y vous du mes a l'amour rien jamais ton " +
    "ta tes son sa ses d'un d'une qu'on n'est j'suis",
  de:
    'ich und die du der das nicht ist es in mir wir dich ein zu mich so den mit auf wie dir was sie wenn nur auch noch ' +
    'kein doch bin hab ja im von für alles mein dein eine immer mehr kann aus hier dem uns er bist sind',
  pt:
    'que não eu e o de você me do da em um uma pra meu minha é mais com seu na se por te tudo nos mas ao vou quando amor ' +
    'só quem ela ele os as sem tá pro teu no a foi eu ser vem nem já esse essa mim',
  nl:
    'ik en de je het een van niet dat in is mijn op met zo maar te voor jij wat als wij heb aan zijn naar om die nog mij ' +
    'ben geen weet ze er dan kan bij',
  sv:
    'jag och du det en att på är i som för inte med dig mig om av vi har så till den när min kan ett vill bara från men ' +
    'ikke og jeg er av deg meg',
  pl: 'nie w i na się że to z jak do mnie ja mi co jest ty tak już ale po za być o kiedy gdy dla cię tylko mam',
  fi: 'on ja ei en se niin mä sä kun mun oon sun että minä sinä vain kuin mutta ole nyt',
  la:
    'et in est deus domine qui tollis gloria tua nobis sanctus sancti spiritu pater noster dominus agnus dei miserere ave ' +
    'maria amen cum saecula tuum tui nostri mundi peccata',
};

/** For each word, the languages that use it: a word of more languages counts less for each. */
const LANGUAGES_OF = new Map<string, string[]>();
for (const [language, words] of Object.entries(COMMON)) {
  for (const word of new Set(words.split(' '))) {
    LANGUAGES_OF.set(word, [...(LANGUAGES_OF.get(word) ?? []), language]);
  }
}

/**
 * The language of some words.
 *
 * @param text The words of a song.
 * @returns Its two letters; `other` for one written in other letters; '' when it cannot be told.
 */
export const languageOf = (text: string): string => {
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  if ((text.match(OTHER_LETTERS)?.length ?? 0) > letters * 0.3) {
    return 'other';
  }
  const words = (text.toLowerCase().match(WORDS) ?? []).map(word => word.replaceAll('’', "'"));
  if (words.length < LEAST_WORDS) {
    return '';
  }
  const shares = new Map<string, number>();
  const kinds = new Map<string, Set<string>>();
  for (const word of words) {
    const languages = LANGUAGES_OF.get(word) ?? LANGUAGES_OF.get(word.replace(/^'/, '')) ?? [];
    for (const language of languages) {
      shares.set(language, (shares.get(language) ?? 0) + 1 / languages.length / words.length);
      kinds.set(language, (kinds.get(language) ?? new Set()).add(word));
    }
  }
  const [[language, share] = ['', 0], [, second] = ['', 0]] = [...shares].sort((a, b) => b[1] - a[1]);
  const clear = share >= LEAST_SHARE && second <= share * CLOSE && (kinds.get(language)?.size ?? 0) >= LEAST_KINDS;
  return clear ? language : '';
};
