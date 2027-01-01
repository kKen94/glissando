import { ChangeDetectionStrategy, Component } from '@angular/core';

import { MOODS } from '@constants';
import { faceGradients } from '@helpers';

/**
 * The gradients that paint the faces, defined once for every `<svg gls-face>` of the page. It shows nothing and takes no
 * room, but it is not hidden: in some browsers what `display: none` hides paints nothing either.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { width: '0', height: '0', 'aria-hidden': 'true' },
  selector: 'svg[gls-face-gradients]',
  styleUrl: './face-gradients.component.scss',
  template: `
    @for (gradient of gradients; track gradient.id) {
      <svg:linearGradient
        gradientUnits="userSpaceOnUse"
        x1="0"
        x2="0"
        [attr.id]="gradient.id"
        [attr.y1]="gradient.heights[0]"
        [attr.y2]="gradient.heights[1]"
      >
        <svg:stop offset="0" [attr.stop-color]="gradient.light[0]" />
        <svg:stop offset="1" [attr.stop-color]="gradient.light[1]" />
      </svg:linearGradient>
    }
  `,
})
export class FaceGradientsComponent {
  protected readonly gradients = MOODS.flatMap(({ id }) => faceGradients(id));
}
