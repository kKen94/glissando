import type { Routes } from '@angular/router';

/**
 * The frame of the top bar and, inside it, the screens. Their code loads in one piece after the start-up; an unknown
 * address goes back to the start. On GitHub Pages every screen has a copy of `index.html` with its name, and any other
 * address gets `404.html`, one more copy. No route has a title: the page's is the same on every screen, and
 * `LanguageService` writes it in the language on show.
 */
export const routes: Routes = [
  {
    path: '',
    loadComponent: async () => (await import('@views')).ShellComponent,
    loadChildren: async () => (await import('@views')).SCREEN_ROUTES,
  },
];
