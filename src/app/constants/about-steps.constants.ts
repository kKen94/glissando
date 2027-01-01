import type { AboutStep } from '@models';

/** How the page works, in three steps: their faces go from sadness to joy, as the glissando above them does. */
export const ABOUT_STEPS: readonly AboutStep[] = [
  { mood: 'sadness', title: 'about.feel.title', text: 'about.feel.text' },
  { mood: 'peace', title: 'about.goal.title', text: 'about.goal.text' },
  { mood: 'joy', title: 'about.listen.title', text: 'about.listen.text' },
];
