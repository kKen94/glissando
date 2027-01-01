import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';

import { LanguageService } from '@services';

import { AppComponent } from '../app/app.component';
import { routes } from '../app/app.routes';
import { provideTestTranslations } from './_translations';

describe('Given the root of the app', () => {
  it('Then the root address shows the welcome screen inside the frame, with every gradient it refers to', async () => {
    expect.assertions(4);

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
    const asked = new Set([...root.innerHTML.matchAll(/url\(#([\w-]+)\)/g)].map(([, id]) => id));
    // The line in the two drawings, and the disc and the shape of the six faces on it.
    expect(asked.size).toBe(2 + 2 * 6);
    expect([...asked].filter(id => root.querySelectorAll(`[id="${id}"]`).length !== 1)).toEqual([]);
  });
});
