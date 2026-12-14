import { inject } from '@angular/core';
import { type CanActivateFn, Router, type Routes } from '@angular/router';

import { SCREENS, hasMood } from '@constants';
import { JourneyService, PlaylistService } from '@services';

import { ConnectComponent } from './connect/connect.component';
import { DetailsComponent } from './details/details.component';
import { DoneComponent } from './done/done.component';
import { GenresComponent } from './genres/genres.component';
import { KeyComponent } from './key/key.component';
import { MoodComponent } from './mood/mood.component';
import { PlaylistComponent } from './playlist/playlist.component';
import { StartComponent } from './start/start.component';
import { WelcomeComponent } from './welcome/welcome.component';

/** A person who has made a playlist before starts from the moods, not from the welcome screen. */
const startFromMoods: CanActivateFn = () =>
  !inject(JourneyService).returning() || inject(Router).createUrlTree([SCREENS.feel]);

/** The arrival needs a start: without one, the person picks it first. */
const needsStart: CanActivateFn = () =>
  hasMood(inject(JourneyService).feel()) || inject(Router).createUrlTree([SCREENS.feel]);

/** The playlist needs its songs, as when the page is opened again after the tab was closed. */
const needsPlaylist: CanActivateFn = () =>
  inject(PlaylistService).songs().length > 0 || inject(Router).createUrlTree([SCREENS.feel]);

/** The last screen needs a playlist saved in Spotify. */
const needsSaved: CanActivateFn = () =>
  inject(PlaylistService).saved() !== undefined || inject(Router).createUrlTree([SCREENS.playlist]);

/**
 * The screens, with what each one needs before it opens. They load with the frame, after the first paint, so the
 * first download carries only Angular and the start-up.
 */
export const SCREEN_ROUTES: Routes = [
  { path: SCREENS.welcome, pathMatch: 'full', canActivate: [startFromMoods], component: WelcomeComponent },
  { path: SCREENS.start, component: StartComponent },
  { path: SCREENS.key, component: KeyComponent },
  { path: SCREENS.connect, component: ConnectComponent },
  { path: SCREENS.genres, component: GenresComponent },
  { path: SCREENS.details, component: DetailsComponent },
  { path: SCREENS.feel, data: { step: 'feel' }, component: MoodComponent },
  { path: SCREENS.goal, data: { step: 'goal' }, canActivate: [needsStart], component: MoodComponent },
  { path: SCREENS.playlist, canActivate: [needsPlaylist], component: PlaylistComponent },
  { path: SCREENS.done, canActivate: [needsSaved], component: DoneComponent },
  { path: '**', redirectTo: SCREENS.welcome },
];
