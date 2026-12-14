import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { DECADES, LYRICS, MAX_ARTISTS, SCREENS } from '@constants';
import { JourneyService } from '@services';

import { IconComponent } from '../shared/icon/icon.component';

/** Optional tastes that make the list more personal: up to three artists, decades, languages of the lyrics. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'screen' },
  imports: [IconComponent, TranslatePipe],
  selector: 'gls-details',
  templateUrl: './details.component.html',
})
export class DetailsComponent {
  protected readonly journey = inject(JourneyService);
  private readonly router = inject(Router);

  protected readonly decades = DECADES;
  protected readonly lyrics = LYRICS;
  protected readonly full = computed(() => this.journey.artists().length >= MAX_ARTISTS);

  /**
   * Adds the artist typed, from the button or from the keyboard's Enter.
   *
   * @param event The form's `submit` event.
   * @param input The artist's field.
   */
  protected add(event: Event, input: HTMLInputElement): void {
    event.preventDefault();
    if (this.journey.addArtist(input.value)) {
      input.value = '';
    }
  }

  protected next(): void {
    void this.router.navigate([SCREENS.feel]);
  }

  protected skip(): void {
    this.journey.skipDetails();
    this.next();
  }
}
