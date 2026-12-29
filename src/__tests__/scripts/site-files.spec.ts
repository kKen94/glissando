import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { ABOUT_QUESTIONS, ABOUT_STEPS, DEFAULT_LANGUAGE, LANGUAGES } from '@constants';
import type { Language } from '@models';

import { languagePage } from '../../../scripts/pages/language-page';
import { readTexts } from '../../../scripts/pages/read-texts';
import { siteFiles } from '../../../scripts/pages/site-files';
import { PAGE_FILE } from '../_paths';
import { textIn } from '../_translations';

const SITE = 'https://glissando.nicolataddei.dev';

/** The file and the address of the page of each language. */
const PAGES: Readonly<Record<Language, { file: string; address: string }>> = {
  it: { file: 'it.html', address: `${SITE}/it` },
  en: { file: 'index.html', address: `${SITE}/` },
  de: { file: 'de.html', address: `${SITE}/de` },
  es: { file: 'es.html', address: `${SITE}/es` },
  fr: { file: 'fr.html', address: `${SITE}/fr` },
};

const source = readFileSync(PAGE_FILE, 'utf8');
const files = siteFiles(source, readTexts);

const parse = (html = ''): Document => new DOMParser().parseFromString(html, 'text/html');

const attributeOf = (page: Document, selector: string, name: string): string =>
  page.querySelector(selector)?.getAttribute(name) ?? '';

/** What the page tells search engines, by the type of each thing. */
const dataOf = (page: Document): Readonly<Record<string, Record<string, unknown>>> => {
  const text = page.querySelector('script[type="application/ld+json"]')?.textContent ?? '';
  const { '@graph': graph } = JSON.parse(text) as { '@graph': Record<string, unknown>[] };
  return Object.fromEntries(graph.map(thing => [String(thing['@type']), thing]));
};

describe('Given the files of the site made from the built page', () => {
  it('Then every language and every screen has its page, and so has any other address', () => {
    expect(Object.keys(files).sort()).toEqual([
      '404.html',
      'connect.html',
      'de.html',
      'details.html',
      'done.html',
      'es.html',
      'feel.html',
      'fr.html',
      'genres.html',
      'goal.html',
      'index.html',
      'it.html',
      'key.html',
      'playlist.html',
      'robots.txt',
      'sitemap.xml',
      'start.html',
    ]);
  });

  it('Then the pages of the screens are the start page, word for word', () => {
    const screens = Object.keys(files).filter(
      name => name.endsWith('.html') && !Object.values(PAGES).some(page => page.file === name),
    );

    expect(screens).toHaveLength(10);
    expect(screens.filter(name => files[name] !== files['index.html'])).toEqual([]);
  });

  describe.each(LANGUAGES)('When the language is %s', language => {
    const { file, address } = PAGES[language];
    const page = parse(files[file]);

    it('Then the page says so, with a title and a text short enough for a list of results', () => {
      expect(page.documentElement.lang).toBe(language);
      expect(page.title).toBe(textIn(language, 'page.title'));
      expect(page.title).toMatch(/^Glissando.{20,51}$/);
      const description = attributeOf(page, 'meta[name="description"]', 'content');
      expect(description).toBe(textIn(language, 'page.description'));
      expect(description).toMatch(/^.{100,160}$/);
    });

    it('Then its address is its own, and it names the page of every language and the one for all the others', () => {
      const others = [...page.querySelectorAll('link[rel="alternate"]')].map(link => [
        link.getAttribute('hreflang'),
        link.getAttribute('href'),
      ]);

      expect(attributeOf(page, 'link[rel="canonical"]', 'href')).toBe(address);
      expect(others).toEqual([
        ...LANGUAGES.map(other => [other, PAGES[other].address]),
        ['x-default', PAGES[DEFAULT_LANGUAGE].address],
      ]);
    });

    it('Then it has the words of the first screen, where the app then starts', () => {
      const words = [...page.querySelectorAll('gls-root :is(h1, h2, h3, p)')].map(element => element.textContent);

      expect(words).toEqual([
        'Glissando',
        textIn(language, 'welcome.text'),
        textIn(language, 'about.title'),
        ...[...ABOUT_STEPS, ...ABOUT_QUESTIONS].flatMap(({ title, text }) => [
          textIn(language, title),
          textIn(language, text),
        ]),
      ]);
    });

    it('Then its data say what the app is, what it costs, and that nobody has voted for it', () => {
      const app = dataOf(page)['WebApplication'];

      expect(app).toMatchObject({
        name: 'Glissando',
        url: address,
        description: textIn(language, 'page.description'),
        isAccessibleForFree: true,
        offers: { price: 0 },
      });
      expect(app).not.toHaveProperty('aggregateRating');
      expect(app).not.toHaveProperty('review');
    });
  });

  it('Then the name of the site is in the data of the home page, where search engines look for it, and only there', () => {
    const named = LANGUAGES.filter(language => 'WebSite' in dataOf(parse(files[PAGES[language].file])));

    expect(named).toEqual([DEFAULT_LANGUAGE]);
    expect(dataOf(parse(files['index.html']))['WebSite']).toEqual({
      '@type': 'WebSite',
      name: 'Glissando',
      url: `${SITE}/`,
    });
  });

  it('Then the list of the pages has those of the languages, and robots.txt says where it is', () => {
    const map = new DOMParser().parseFromString(files['sitemap.xml'] ?? '', 'application/xml');

    expect([...map.querySelectorAll('url > loc')].map(place => place.textContent)).toEqual(
      LANGUAGES.map(language => PAGES[language].address),
    );
    expect(files['robots.txt']).toBe(`User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
  });
});

describe('Given a text with characters that mean something in HTML', () => {
  it('Then it arrives as it is in the title, in an attribute, in the words and in the data', () => {
    const odd = `</script><b class="x">Tom & 'Jerry'</b>`;
    const texts = { ...readTexts('en'), 'page.title': odd, 'page.description': odd, 'welcome.text': odd };
    const page = parse(languagePage(source, 'en', texts));

    expect(page.title).toBe(odd);
    expect(attributeOf(page, 'meta[name="description"]', 'content')).toBe(odd);
    expect(page.querySelector('gls-root .lead')?.textContent).toBe(odd);
    expect(dataOf(page)['WebApplication']?.['description']).toBe(odd);
  });
});

describe('Given something that a page would go out without', () => {
  it('Then the build stops at a text that is not there', () => {
    const texts = Object.fromEntries(Object.entries(readTexts('en')).filter(([key]) => key !== 'about.title'));

    expect(() => languagePage(source, 'en', texts)).toThrow('about.title');
  });

  it.each([
    ['missing', source.replace('<gls-root></gls-root>', '<gls-root>…</gls-root>')],
    ['there twice', source.replace('<gls-root></gls-root>', '<gls-root></gls-root><gls-root></gls-root>')],
  ])('Then the build stops when the place of the words is %s', (_, built) => {
    expect(() => languagePage(built, 'en', readTexts('en'))).toThrow('<gls-root></gls-root>');
  });
});
