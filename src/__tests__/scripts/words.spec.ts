import { describe, expect, it } from 'vitest';

import { languageOf } from '../../../scripts/atlas/words';

describe('Given the words of a song', () => {
  // Sentences written for these tests: no song has them.
  it.each([
    ['it', 'Quando la sera torno a casa non so mai che cosa dire, ma poi ti penso e tutto è più leggero di prima'],
    ['it', 'Nun saccio cchiù che dicere, ma si tu viene cu me ’o mare è cchiù bello e ’a notte nun fa paura'],
    ['en', 'When I come home at night I never know what to say, but then I think of you and it all gets lighter'],
    ['es', 'Cuando vuelvo a casa por la noche nunca sé qué decir, pero luego pienso en ti y todo es más ligero'],
    [
      'fr',
      'Quand je rentre le soir je ne sais jamais quoi dire, mais je pense à toi et tout est plus léger dans la rue',
    ],
    [
      'de',
      'Wenn ich am Abend nach Hause komme weiß ich nie was ich sagen soll, aber dann denke ich an dich und es ist gut',
    ],
    ['pt', 'Quando eu volto pra casa não sei o que dizer, mas depois penso em você e tudo fica mais leve no meu dia'],
    ['nl', 'Als ik in de avond naar huis kom weet ik niet wat ik moet zeggen, maar dan denk ik aan je en het is goed'],
    ['other', 'Когда я прихожу домой вечером, я не знаю, что сказать, но потом я думаю о тебе, и всё легче'],
    ['other', '夜に家へ帰ると、何を言えばいいのか分からない。でも君のことを思うと、心が軽くなる baby'],
  ])('Then the ones they use most tell its language: %s', (language, words) => {
    expect(languageOf(words)).toBe(language);
  });

  it('Then a foreign refrain does not change it', () => {
    expect(
      languageOf(
        'Quando la sera torno a casa non so mai che cosa dire, ma poi ti penso e tutto è più leggero. ' +
          'Oh baby, stay with me',
      ),
    ).toBe('it');
  });

  it('Then few words, words of no language, or two languages as much, tell nothing', () => {
    expect([
      languageOf(''),
      languageOf('Quando la sera torno a casa'),
      languageOf('la la la oh oh oh na na na hey hey hey da da da doo doo doo uh uh uh'.replaceAll('la', 'lalla')),
      languageOf(
        'Quando la sera torno a casa non so mai che cosa dire. When I come home at night I never know what to say',
      ),
    ]).toEqual(['', '', '', '']);
  });
});
