import { Component, type Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { InstalledAppService, LanguageService, ToastService } from '@services';
import { ShellComponent } from '@views';

import { clearStorage, provideScreenTesting } from '../../_dom';
import { FakeListening, provideListening } from '../../_listening';

@Component({ selector: 'gls-titled', template: '<main><h1 tabindex="-1">Title</h1></main>' })
class TitledComponent {}

const shell = async (providers: Provider[] = []): Promise<{ router: Router; scrollTo: ReturnType<typeof vi.fn> }> => {
  TestBed.configureTestingModule({
    providers: [
      ...provideScreenTesting(),
      ...providers,
      provideRouter([
        { path: 'one', component: TitledComponent },
        { path: 'two', component: TitledComponent },
      ]),
    ],
  });
  await TestBed.inject(LanguageService).choose('en');
  const scrollTo = vi.fn();
  vi.spyOn(window, 'scrollTo').mockImplementation(scrollTo);
  const fixture = TestBed.createComponent(ShellComponent);
  document.body.append(fixture.nativeElement as HTMLElement);
  const router = TestBed.inject(Router);
  await router.navigateByUrl('/one');
  await fixture.whenStable();
  return { router, scrollTo };
};

describe('Given the frame of the screens', () => {
  afterEach(() => {
    document.body.replaceChildren();
    clearStorage();
  });

  it('Then the first screen keeps the focus where the browser puts it', async () => {
    expect.assertions(2);

    const { scrollTo } = await shell();

    expect(scrollTo).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(document.body);
  });

  it('Then a new screen starts from the top, with the focus on its title', async () => {
    expect.assertions(2);

    const { router, scrollTo } = await shell();
    await router.navigateByUrl('/two');
    await vi.waitFor(() => {
      if (scrollTo.mock.calls.length === 0) {
        throw new Error('Not rendered yet');
      }
    });

    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    expect(document.activeElement?.textContent).toBe('Title');
  });

  it('Then a message with an undo goes away with its screen, and a plain one stays', async () => {
    expect.assertions(2);

    const { router } = await shell();
    const toasts = TestBed.inject(ToastService);

    toasts.show({ text: 'playlist.changed', undo: () => undefined });
    await router.navigateByUrl('/two');
    expect(toasts.current()).toBeUndefined();
    toasts.show({ text: 'spotify.connected' });
    await router.navigateByUrl('/one');
    expect(toasts.current()?.text).toBe('spotify.connected');
  });

  it('Then the listening is read as the page opens', async () => {
    expect.assertions(1);

    const listening = new FakeListening();
    await shell([provideListening(listening)]);

    expect(listening.ensure).toHaveBeenCalledOnce();
  });

  it('Then the installed app starts to keep its copy as the page opens', async () => {
    expect.assertions(1);

    const app = { keepCopy: vi.fn<InstalledAppService['keepCopy']>().mockResolvedValue() };
    await shell([{ provide: InstalledAppService, useValue: app }]);

    expect(app.keepCopy).toHaveBeenCalledOnce();
  });
});
