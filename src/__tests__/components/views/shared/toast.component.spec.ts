import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { LanguageService, ToastService } from '@services';

import { ToastComponent } from '../../../../app/components/views/shared/toast/toast.component';
import { byAutomation, hasAutomation, tap } from '../../../helpers/dom';
import { provideTestTranslations } from '../../../helpers/translations';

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
  it('Then it shows the text with its values, and an undo that runs once and closes the message', async () => {
    expect.assertions(4);

    const { fixture, page } = await toastOnScreen();
    const undo = vi.fn();
    const toasts = TestBed.inject(ToastService);

    toasts.show({ text: 'common.progress', params: { step: 2, total: 5 } });
    await fixture.whenStable();
    expect(byAutomation(page, 'toast').textContent?.trim()).toBe('Step 2 of 5');
    expect(hasAutomation(page, 'toast-undo')).toBe(false);

    toasts.show({ text: 'playlist.changed', undo });
    await fixture.whenStable();
    await tap(fixture, 'toast-undo');
    expect(undo).toHaveBeenCalledOnce();
    expect(hasAutomation(page, 'toast')).toBe(false);
  });

  it('Then an undo with no message does nothing', async () => {
    expect.assertions(1);

    const { fixture } = await toastOnScreen();

    expect(() => fixture.componentInstance['undo']()).not.toThrow();
  });
});
