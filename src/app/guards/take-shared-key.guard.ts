import { inject } from '@angular/core';
import { type CanActivateFn, RedirectCommand, Router } from '@angular/router';

import { SCREENS } from '@constants';
import { SpotifyKeyService } from '@services';

/**
 * Takes the key of a friend's link opened where the page already is: only the part after `#` changes, so the browser
 * loads nothing, and the start-up, which takes the key otherwise, does not run again. The screen then opens once more
 * at the address without the key, or the router would write it back; the title takes the focus, as on a new screen.
 */
export const takeSharedKeyGuard: CanActivateFn = () =>
  !inject(SpotifyKeyService).takeSharedKey() ||
  new RedirectCommand(inject(Router).createUrlTree([SCREENS.welcome]), { onSameUrlNavigation: 'reload' });
