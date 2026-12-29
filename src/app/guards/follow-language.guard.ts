import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';

import { languageOfPage, languagePath } from '@helpers';
import { LanguageService } from '@services';

/**
 * Keeps the address of the first screen in the language on show. A person who came in by `/it`, picked German on a
 * later screen and goes back with the browser finds the first screen in German: its address becomes `/de`, or a reload
 * would speak Italian again. When a visit starts, the language is already the one the address asks for.
 */
export const followLanguageGuard: CanActivateFn = (_, { url }) => {
  const asked = languageOfPage(url);
  const current = inject(LanguageService).current();
  return asked === undefined || asked === current || inject(Router).createUrlTree([`/${languagePath(current)}`]);
};
