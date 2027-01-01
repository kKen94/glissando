import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { MOODS } from '@constants';
import { LanguageService } from '@services';

import { FacePickerComponent } from '../../../../app/components/views/shared/face-picker/face-picker.component';
import { byAutomation, facesIn } from '../../../_dom';
import { provideTestTranslations } from '../../../_translations';

const POWER = MOODS.findIndex(mood => mood.id === 'power');
const SADNESS = MOODS.findIndex(mood => mood.id === 'sadness');

/** The ten faces open under a song that shows power, in the document so they can take the focus. */
const picker = async (): Promise<{ fixture: ComponentFixture<FacePickerComponent>; page: HTMLElement }> => {
  TestBed.configureTestingModule({ providers: [provideTestTranslations()] });
  await TestBed.inject(LanguageService).choose('en');
  const fixture = TestBed.createComponent(FacePickerComponent);
  fixture.componentRef.setInput('face', POWER);
  const page = fixture.nativeElement as HTMLElement;
  document.body.append(page);
  await fixture.whenStable();
  return { fixture, page };
};

describe('Given the ten faces under a song', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('Then they open on the face the song shows, and ask how it makes the person feel', async () => {
    expect.assertions(5);

    const { page } = await picker();
    const shown = byAutomation(page, 'pick-power');

    expect(page.querySelectorAll('.face')).toHaveLength(10);
    expect([shown.getAttribute('aria-pressed'), shown.textContent?.trim()]).toEqual(['true', 'power']);
    expect(facesIn(shown)).toEqual(['power']);
    expect(document.activeElement).toBe(shown);
    expect(page.querySelector(`#${page.getAttribute('aria-labelledby') ?? ''}`)?.textContent).toBe(
      'How does it make you feel?',
    );
  });

  it('Then a tap says which face, and Escape leaves them as they were', async () => {
    expect.assertions(2);

    const { fixture, page } = await picker();
    const picked: number[] = [];
    let closed = 0;
    fixture.componentInstance.picked.subscribe(face => picked.push(face));
    fixture.componentInstance.closed.subscribe(() => (closed += 1));

    byAutomation(page, 'pick-sadness').click();
    byAutomation(page, 'pick-sadness').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(picked).toEqual([SADNESS]);
    expect(closed).toBe(1);
  });
});
