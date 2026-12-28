import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { LANGUAGES, LEGAL_SECTIONS, STORAGE_KEYS } from '@constants';
import type { Language } from '@models';
import { FeedbackService } from '@services';

import { LegalComponent } from '../../../../app/components/views/shared/legal/legal.component';
import { type Screen, byAutomation, clearStorage, showScreen, tap, textOf } from '../../../_dom';
import { textIn } from '../../../_translations';

const openLegal = async (): Promise<Screen<LegalComponent>> => {
  const screen = await showScreen(LegalComponent);
  screen.fixture.componentInstance.open();
  await screen.fixture.whenStable();
  return screen;
};

const sheet = (screen: Screen<LegalComponent>): HTMLDialogElement =>
  byAutomation<HTMLDialogElement>(screen.page, 'legal-sheet');

/** The songs a person swapped with 👎, as the privacy policy names them in each language. */
const SWAPPED_SONGS: Readonly<Record<Language, string>> = {
  de: 'die getauschten Songs',
  en: 'the songs you changed',
  es: 'las canciones que cambiaste',
  fr: 'les morceaux changés',
  it: 'le canzoni cambiate',
};

describe('Given the terms and privacy sheet', () => {
  afterEach(() => {
    clearStorage();
  });

  it('Then it shows every part, each paragraph and its link, which opens in a new tab', async () => {
    expect.assertions(4);

    const screen = await openLegal();
    expect([sheet(screen).hasAttribute('open'), sheet(screen).getAttribute('aria-label')]).toEqual([
      true,
      textIn('en', 'legal.title'),
    ]);
    expect(sheet(screen).querySelector('h2')?.textContent?.trim()).toBe(textIn('en', 'legal.title'));

    const shown = LEGAL_SECTIONS.map(section => {
      const part = byAutomation(sheet(screen), section.title);
      return {
        title: part.querySelector('h3')?.textContent?.trim(),
        paragraphs: section.paragraphs.map(paragraph => {
          const text = byAutomation(part, paragraph.text);
          const link = text.querySelector('a');
          return {
            text: text.textContent?.includes(textIn('en', paragraph.text)),
            link: link && [link.getAttribute('href'), link.textContent?.trim(), link.target, link.rel],
          };
        }),
      };
    });
    expect(shown).toEqual(
      LEGAL_SECTIONS.map(section => ({
        title: textIn('en', section.title),
        paragraphs: section.paragraphs.map(paragraph => ({
          text: true,
          link: paragraph.link ? [paragraph.link.url, textIn('en', paragraph.link.label), '_blank', 'noopener'] : null,
        })),
      })),
    );
    expect(textOf(sheet(screen), 'legal-updated')).toBe(textIn('en', 'legal.updated'));
  });

  it('Then the storage paragraph names the songs swapped, which the page keeps in localStorage, in every language', () => {
    TestBed.inject(FeedbackService).change('song');
    TestBed.inject(FeedbackService).correct('other song', 1);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.feedback) ?? '{}')).toEqual({
      liked: [],
      changed: ['song'],
      faces: { 'other song': 'sadness' },
    });

    const missing = LANGUAGES.filter(
      language =>
        !textIn(language, 'legal.privacy.browser').includes(SWAPPED_SONGS[language]) ||
        !textIn(language, 'legal.privacy.cookies').split('sessionStorage')[0]?.includes(SWAPPED_SONGS[language]),
    );
    expect(missing).toEqual([]);
  });

  it('Then its title takes the focus as it opens', async () => {
    expect.assertions(1);

    const screen = await openLegal();

    expect(document.activeElement).toBe(sheet(screen).querySelector('h2'));
  });

  it('Then the close button and a tap on the backdrop close it, and a tap inside it does not', async () => {
    expect.assertions(4);

    const screen = await openLegal();
    const paragraph = byAutomation(sheet(screen), 'legal.terms.title');
    paragraph.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    paragraph.click();
    expect(sheet(screen).hasAttribute('open')).toBe(true);
    // Text selected from inside the sheet and let go on the backdrop: its click lands on the sheet.
    sheet(screen).click();
    expect(sheet(screen).hasAttribute('open')).toBe(true);
    sheet(screen).dispatchEvent(new Event('pointerdown'));
    sheet(screen).click();
    expect(sheet(screen).hasAttribute('open')).toBe(false);

    screen.fixture.componentInstance.open();
    await tap(screen.fixture, 'legal-close');
    expect(sheet(screen).hasAttribute('open')).toBe(false);
  });
});
