import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';

import { SCREENS } from '@constants';
import { JourneyService } from '@services';

/** A person who has made a playlist before starts from the moods, not from the welcome screen. */
export const startFromMoodsGuard: CanActivateFn = () =>
  !inject(JourneyService).returning() || inject(Router).createUrlTree([SCREENS.feel]);
