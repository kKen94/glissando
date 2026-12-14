import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';

import { SCREENS } from '@constants';
import { hasMood } from '@helpers';
import { JourneyService } from '@services';

/** The arrival needs a start: without one, the person picks it first. */
export const needsStartGuard: CanActivateFn = () =>
  hasMood(inject(JourneyService).feel()) || inject(Router).createUrlTree([SCREENS.feel]);
