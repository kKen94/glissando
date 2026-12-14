import type { Routes } from '@angular/router';

/** The screens. Each one loads its own code the first time it opens; an unknown address goes back to the start. */
export const routes: Routes = [
  {
    path: '',
    title: 'Glissando',
    loadComponent: async () => (await import('@views')).WelcomeComponent,
  },
  { path: '**', redirectTo: '' },
];
