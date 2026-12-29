import { afterEach, describe, expect, it } from 'vitest';

import { ABOUT_QUESTIONS, ABOUT_STEPS } from '@constants';

import { AboutComponent } from '../../../../app/components/views/shared/about/about.component';
import { byAutomation, clearStorage, showScreen } from '../../../_dom';
import { textIn } from '../../../_translations';

/** The texts of the elements a selector finds, in the order of the page. */
const textsOf = (root: ParentNode, selector: string): string[] =>
  [...root.querySelectorAll(selector)].map(element => element.textContent?.trim() ?? '');

describe('Given what the page does, under the first screen', () => {
  afterEach(() => {
    clearStorage();
  });

  it('Then it tells the steps, each with its face, then answers the questions', async () => {
    expect.assertions(3);

    const { page } = await showScreen(AboutComponent);
    const about = byAutomation(page, 'about');

    expect(textsOf(about, 'ol .disc')).toEqual(ABOUT_STEPS.map(step => step.emoji));
    expect(textsOf(about, 'ol h3, ol p')).toEqual(
      ABOUT_STEPS.flatMap(step => [textIn('en', step.title), textIn('en', step.text)]),
    );
    expect(textsOf(about, '.answers h3, .answers p')).toEqual(
      ABOUT_QUESTIONS.flatMap(question => [textIn('en', question.title), textIn('en', question.text)]),
    );
  });

  it('Then a screen reader finds it by its title, and does not read the faces, which add nothing', async () => {
    expect.assertions(2);

    const { page } = await showScreen(AboutComponent);
    const title = page.querySelector(`#${byAutomation(page, 'about').getAttribute('aria-labelledby') ?? 'none'}`);

    expect(title?.textContent?.trim()).toBe(textIn('en', 'about.title'));
    expect([...page.querySelectorAll('.disc')].map(face => face.getAttribute('aria-hidden'))).toEqual(
      ABOUT_STEPS.map(() => 'true'),
    );
  });
});
