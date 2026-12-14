import type { Routes } from '@angular/router';

/**
 * The frame of the top bar and, inside it, the screens. Their code loads in one piece after the start-up; an unknown
 * address goes back to the start. GitHub Pages serves the page for any address through `404.html`, a copy of
 * `index.html`.
 */
export const routes: Routes = [
  {
    path: '',
    title: 'Glissando',
    loadComponent: async () => (await import('@views')).ShellComponent,
    loadChildren: async () => (await import('@views')).SCREEN_ROUTES,
  },
];
