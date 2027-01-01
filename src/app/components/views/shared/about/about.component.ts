import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { ABOUT_QUESTIONS, ABOUT_STEPS } from '@constants';

import { FaceComponent } from '../face/face.component';

/**
 * What the page does, under the way in: three steps and a few questions, for who wants to know before starting. The
 * page of each language has the same words in its file too, for who reads it without running it, a search engine first
 * of all: `scripts/pages` writes them there from the same lists.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FaceComponent, TranslatePipe],
  selector: 'gls-about',
  styleUrl: './about.component.scss',
  templateUrl: './about.component.html',
})
export class AboutComponent {
  protected readonly steps = ABOUT_STEPS;
  protected readonly questions = ABOUT_QUESTIONS;
}
