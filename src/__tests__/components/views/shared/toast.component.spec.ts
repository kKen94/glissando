import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { LANGUAGES } from '@constants';
import { LanguageService, ToastService } from '@services';

import { ToastComponent } from '../../../../app/components/views/shared/toast/toast.component';
import { byAutomation, facesIn, hasAutomation, tap } from '../../../_dom';
import { provideTestTranslations, textIn } from '../../../_translations';

const toastOnScreen = async (): Promise<{
  page: HTMLElement;
  fixture: ReturnType<typeof TestBed.createComponent<ToastComponent>>;
}> => {
  TestBed.configureTestingModule({ providers: [provideTestTranslations()] });
  await TestBed.inject(LanguageService).choose('en');
  const fixture = TestBed.createComponent(ToastComponent);
  await fixture.whenStable();
  return { fixture, page: fixture.nativeElement as HTMLElement };
};

describe('Given the message at the bottom', () => {
  it('Then it shows the text, and an undo that runs once and closes the message', async () => {
    expect.assertions(5);

    const { fixture, page } = await toastOnScreen();
    const undo = vi.fn();
    const toasts = TestBed.inject(ToastService);

    toasts.show({ text: 'playlist.liked' });
    await fixture.whenStable();
    expect(byAutomation(page, 'toast').textContent?.trim()).toBe(textIn('en', 'playlist.liked'));
    expect(facesIn(page)).toEqual([]);
    expect(hasAutomation(page, 'toast-undo')).toBe(false);

    toasts.show({ text: 'playlist.changed', undo });
    await fixture.whenStable();
    await tap(fixture, 'toast-undo');
    expect(undo).toHaveBeenCalledOnce();
    expect(hasAutomation(page, 'toast')).toBe(false);
  });

  it.each(LANGUAGES)('Then a face goes in the text, where a screen reader reads its name: %s', async language => {
    expect.assertions(4);

    const { fixture, page } = await toastOnScreen();
    const toasts = TestBed.inject(ToastService);
    await TestBed.inject(LanguageService).choose(language);

    for (const text of ['playlist.face.moved', 'playlist.face.kept']) {
      toasts.show({ face: { id: 'joy', name: 'moods.joy' }, text });
      await fixture.whenStable();

      expect(facesIn(byAutomation(page, 'toast'))).toEqual(['joy']);
      const words = textIn(language, text).replace('{{face}}', textIn(language, 'moods.joy'));
      expect(byAutomation(page, 'toast').textContent?.trim()).toBe(words);
    }
  });

  it('Then a message on screen follows a new language, with its face', async () => {
    expect.assertions(2);

    const { fixture, page } = await toastOnScreen();
    TestBed.inject(ToastService).show({ face: { id: 'joy', name: 'moods.joy' }, text: 'playlist.face.moved' });
    await fixture.whenStable();
    await TestBed.inject(LanguageService).choose('it');
    await fixture.whenStable();

    expect(facesIn(byAutomation(page, 'toast'))).toEqual(['joy']);
    expect(byAutomation(page, 'toast').textContent?.trim()).toBe("Per te è gioia: qui c'è un'altra canzone");
  });

  it('Then an undo with no message does nothing', async () => {
    expect.assertions(1);

    const { fixture } = await toastOnScreen();

    expect(() => fixture.componentInstance['undo']()).not.toThrow();
  });
});
