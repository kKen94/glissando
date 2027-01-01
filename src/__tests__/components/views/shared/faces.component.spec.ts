import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { MOODS, NO_MOODS } from '@constants';
import { LanguageService } from '@services';

import { FacesComponent } from '../../../../app/components/views/shared/faces/faces.component';
import { byAutomation, facesIn } from '../../../_dom';
import { provideTestTranslations } from '../../../_translations';

describe('Given the ten faces', () => {
  it('Then each face says its name and level, shows its dots, and a tap says which face and pops it', async () => {
    expect.assertions(7);

    TestBed.configureTestingModule({ providers: [provideTestTranslations()] });
    await TestBed.inject(LanguageService).choose('en');
    const fixture = TestBed.createComponent(FacesComponent);
    fixture.componentRef.setInput(
      'levels',
      MOODS.map((_, index) => (index === 1 ? 2 : 0)),
    );
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const stepped: number[] = [];
    fixture.componentInstance.stepped.subscribe(index => stepped.push(index));
    const sadness = byAutomation(page, 'face-sadness');

    expect(page.querySelectorAll('.face')).toHaveLength(10);
    expect(facesIn(page)).toEqual(MOODS.map(mood => mood.id));
    expect(sadness.getAttribute('aria-label')).toBe('sadness: a lot');
    expect(sadness.querySelectorAll('i.on')).toHaveLength(2);
    sadness.click();
    await fixture.whenStable();
    expect(stepped).toEqual([1]);
    expect(sadness.classList.contains('pop')).toBe(true);
    sadness.dispatchEvent(new Event('animationend'));
    await fixture.whenStable();
    expect(sadness.classList.contains('pop')).toBe(false);
  });

  it('Then levels shorter than the faces count the missing ones as none', async () => {
    expect.assertions(1);

    TestBed.configureTestingModule({ providers: [provideTestTranslations()] });
    await TestBed.inject(LanguageService).choose('en');
    const fixture = TestBed.createComponent(FacesComponent);
    fixture.componentRef.setInput('levels', NO_MOODS.slice(0, 1));
    await fixture.whenStable();

    expect(byAutomation(fixture.nativeElement as HTMLElement, 'face-joy').getAttribute('aria-label')).toBe('joy: none');
  });
});
