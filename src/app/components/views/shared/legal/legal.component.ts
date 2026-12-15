import { ChangeDetectionStrategy, Component, type ElementRef, viewChild } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { LEGAL_SECTIONS } from '@constants';
import { closeSheet, closeSheetOnBackdrop, openSheet } from '@helpers';

import { IconComponent } from '../icon/icon.component';

/**
 * The terms of use and the privacy policy, in a sheet over the screen: Spotify asks to show both before the sign-in.
 * Closed, the sheet takes no room where it sits, also in a row of buttons.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  imports: [IconComponent, TranslatePipe],
  selector: 'gls-legal',
  templateUrl: './legal.component.html',
})
export class LegalComponent {
  protected readonly sections = LEGAL_SECTIONS;

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private pressed: EventTarget | null = null;

  /** Shows the sheet. */
  open(): void {
    openSheet(this.dialog().nativeElement);
  }

  protected close(): void {
    closeSheet(this.dialog().nativeElement);
  }

  /** Remembers where a press on the sheet started: a tap closes it only when pressed on the backdrop too. */
  protected press(event: Event): void {
    this.pressed = event.target;
  }

  protected closeOnBackdrop(event: MouseEvent): void {
    closeSheetOnBackdrop(event, this.dialog().nativeElement, this.pressed);
  }
}
