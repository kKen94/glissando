import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';

import { SCREENS } from '@constants';
import { PlaylistService } from '@services';

/** The playlist needs one being made, or made: not after the tab was closed, nor before the moods are picked. */
export const needsPlaylistGuard: CanActivateFn = () =>
  inject(PlaylistService).status() !== 'idle' || inject(Router).createUrlTree([SCREENS.feel]);
