import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** The icons of the interface, drawn with strokes in the current text color. */
export type IconName =
  'arrow' | 'back' | 'check' | 'close' | 'external' | 'globe' | 'list' | 'settings' | 'thumbDown' | 'thumbUp';

/** One icon. It is decorative: the button or link around it carries the name a screen reader reads. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  selector: 'gls-icon',
  template: `
    @if (name() === 'arrow') {
      <svg class="icon arrow" viewBox="0 0 96 20" aria-hidden="true"><path d="M3 10h88M82 3l9 7-9 7" /></svg>
    } @else {
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
        @switch (name()) {
          @case ('back') {
            <path d="M15 5l-7 7 7 7" />
          }
          @case ('check') {
            <path d="M5 12.5l4.2 4.2L19 7" />
          }
          @case ('close') {
            <path d="M6 6l12 12M18 6L6 18" />
          }
          @case ('external') {
            <path d="M7 17L17 7M9 7h8v8" />
          }
          @case ('globe') {
            <circle cx="12" cy="12" r="9" />
            <path d="M3 12h18M12 3c2.4 2.5 3.6 5.5 3.6 9s-1.2 6.5-3.6 9c-2.4-2.5-3.6-5.5-3.6-9S9.6 5.5 12 3z" />
          }
          @case ('list') {
            <path d="M9 6h11M9 12h11M9 18h11" />
            <circle cx="4.5" cy="6" r="1.2" />
            <circle cx="4.5" cy="12" r="1.2" />
            <circle cx="4.5" cy="18" r="1.2" />
          }
          @case ('settings') {
            <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
            <circle cx="15" cy="7" r="2" />
            <circle cx="9" cy="17" r="2" />
          }
          @case ('thumbDown') {
            <path
              d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17"
            />
          }
          @case ('thumbUp') {
            <path
              d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"
            />
          }
        }
      </svg>
    }
  `,
})
export class IconComponent {
  /** Which icon. */
  readonly name = input.required<IconName>();
}
