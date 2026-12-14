import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';

import { LanguageService } from '@services';

import { AppComponent } from '../app/app.component';
import { routes } from '../app/app.routes';
import { provideTestTranslations } from './helpers/translations';

describe('Given the app shell', () => {
  it('Then the root address shows the welcome screen inside it', async () => {
    expect.assertions(1);

    TestBed.configureTestingModule({ providers: [provideRouter(routes), provideTestTranslations()] });
    await TestBed.inject(LanguageService).choose('en');
    const fixture = TestBed.createComponent(AppComponent);

    await TestBed.inject(Router).navigateByUrl('/');
    await fixture.whenStable();

    const shell = fixture.nativeElement as HTMLElement;
    expect(shell.querySelector('gls-welcome h1')?.textContent).toBe('Glissando');
  });
});
