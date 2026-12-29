import type { Route, Routes } from '@angular/router';

import { LANGUAGES, SCREENS } from '@constants';
import {
  followLanguageGuard,
  needsPlaylistGuard,
  needsSavedGuard,
  needsStartGuard,
  startFromMoodsGuard,
  takeSharedKeyGuard,
} from '@guards';
import { languagePath } from '@helpers';

import { ConnectComponent } from './connect/connect.component';
import { DetailsComponent } from './details/details.component';
import { DoneComponent } from './done/done.component';
import { GenresComponent } from './genres/genres.component';
import { KeyComponent } from './key/key.component';
import { MoodComponent } from './mood/mood.component';
import { PlaylistComponent } from './playlist/playlist.component';
import { StartComponent } from './start/start.component';
import { WelcomeComponent } from './welcome/welcome.component';

/**
 * The screens, with what each one needs before it opens. They load with the frame, after the first paint, so the
 * first download carries only Angular and the start-up. The welcome screen has an address in each language, such as
 * `/it`, besides the root (ADR 0009).
 */
export const SCREEN_ROUTES: Routes = [
  ...LANGUAGES.map((language): Route => ({
    path: languagePath(language),
    pathMatch: 'full',
    canActivate: [takeSharedKeyGuard, startFromMoodsGuard, followLanguageGuard],
    // Also when only the part after `#` changes, as for a friend's link opened where this screen already is.
    runGuardsAndResolvers: 'always',
    component: WelcomeComponent,
  })),
  { path: SCREENS.start, component: StartComponent },
  { path: SCREENS.key, component: KeyComponent },
  { path: SCREENS.connect, component: ConnectComponent },
  { path: SCREENS.genres, component: GenresComponent },
  { path: SCREENS.details, component: DetailsComponent },
  { path: SCREENS.feel, data: { step: 'feel' }, component: MoodComponent },
  { path: SCREENS.goal, data: { step: 'goal' }, canActivate: [needsStartGuard], component: MoodComponent },
  { path: SCREENS.playlist, canActivate: [needsPlaylistGuard], component: PlaylistComponent },
  { path: SCREENS.done, canActivate: [needsSavedGuard], component: DoneComponent },
  { path: '**', redirectTo: SCREENS.welcome },
];
