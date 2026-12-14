import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';

import { SCREENS } from '@constants';
import { PlaylistService } from '@services';

/** The playlist needs its songs, as when the page is opened again after the tab was closed. */
export const needsPlaylistGuard: CanActivateFn = () =>
  inject(PlaylistService).songs().length > 0 || inject(Router).createUrlTree([SCREENS.feel]);
