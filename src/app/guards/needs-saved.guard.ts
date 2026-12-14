import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';

import { SCREENS } from '@constants';
import { PlaylistService } from '@services';

/** The last screen needs a playlist saved in Spotify. */
export const needsSavedGuard: CanActivateFn = () =>
  inject(PlaylistService).saved() !== undefined || inject(Router).createUrlTree([SCREENS.playlist]);
