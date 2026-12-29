import type { AboutStep } from '@models';

/** How the page works, in three steps: their faces go from sadness to joy, as the glissando above them does. */
export const ABOUT_STEPS: readonly AboutStep[] = [
  { emoji: '😢', color: '#3d7be0', title: 'about.feel.title', text: 'about.feel.text' },
  { emoji: '😌', color: '#35b59a', title: 'about.goal.title', text: 'about.goal.text' },
  { emoji: '😄', color: '#f2bd12', title: 'about.listen.title', text: 'about.listen.text' },
];
