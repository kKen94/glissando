import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { LegalComponent } from '../legal/legal.component';

/**
 * The line next to every button that leaves for Spotify's sign-in: what connecting lets the page read, and the terms of
 * use and the privacy policy the person agrees to, which open from it. Spotify asks to show both before the sign-in.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  imports: [LegalComponent, TranslatePipe],
  selector: 'gls-consent',
  templateUrl: './consent.component.html',
})
export class ConsentComponent {}
