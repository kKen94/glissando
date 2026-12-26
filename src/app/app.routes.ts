import type { Routes } from '@angular/router';

/**
 * The frame of the top bar and, inside it, the screens. Their code loads in one piece after the start-up; an unknown
 * address goes back to the start. On GitHub Pages every screen has a copy of `index.html` with its name, and any other
 * address gets `404.html`, one more copy.
 */
export const routes: Routes = [
  {
    path: '',
    title: 'Glissando',
    loadComponent: async () => (await import('@views')).ShellComponent,
    loadChildren: async () => (await import('@views')).SCREEN_ROUTES,
  },
];
