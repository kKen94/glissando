import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';

import { LanguageService } from '@services';

import { AppComponent } from '../app/app.component';
import { routes } from '../app/app.routes';
import { provideTestTranslations } from './helpers/translations';

describe('Given the root of the app', () => {
  it('Then the root address shows the welcome screen inside the frame', async () => {
    expect.assertions(2);

    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting(), provideTestTranslations()],
    });
    await TestBed.inject(LanguageService).choose('en');
    const fixture = TestBed.createComponent(AppComponent);

    await TestBed.inject(Router).navigateByUrl('/');
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('gls-shell gls-top-bar')).not.toBeNull();
    expect(root.querySelector('gls-shell gls-welcome h1')?.textContent).toBe('Glissando');
  });
});
