import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { paintedFace } from '@helpers';
import type { MoodId } from '@models';

/**
 * The picture of a face, in the SVG element it is put on, which is as wide as its disc. It is decorative: what is around
 * it has the name of the mood. Its gradients are those of `<svg gls-face-gradients>`, once for the whole page.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { viewBox: '0 0 100 100', 'aria-hidden': 'true', '[attr.data-mood]': 'mood()' },
  selector: 'svg[gls-face]',
  styleUrl: './face.component.scss',
  template: `
    <svg:circle cx="50" cy="50" r="50" [attr.fill]="face().disc" />
    @for (layer of face().layers; track $index) {
      <svg:path
        stroke-linecap="round"
        stroke-linejoin="round"
        [attr.d]="layer.d"
        [attr.fill]="layer.fill"
        [attr.stroke]="layer.stroke"
        [attr.stroke-width]="layer.width"
      />
    }
  `,
})
export class FaceComponent {
  /** Which face, by its mood. */
  readonly mood = input.required<MoodId>();

  protected readonly face = computed(() => paintedFace(this.mood()));
}
