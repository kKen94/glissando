import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  DestroyRef,
  Injector,
  afterNextRender,
  inject,
} from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';

import { ToastService } from '@services';

import { ToastComponent } from '../shared/toast/toast.component';
import { TopBarComponent } from '../shared/top-bar/top-bar.component';

/**
 * The frame of every screen: the top bar, the screen, and the message at the bottom. After a change of screen the
 * page goes back to the top and the focus moves to the new title, so a screen reader reads where the person is. A
 * message with an undo goes away with its screen: what it would undo is no longer there.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'app' },
  imports: [RouterOutlet, ToastComponent, TopBarComponent],
  selector: 'gls-shell',
  template: '<gls-top-bar /><router-outlet /><gls-toast />',
})
export class ShellComponent {
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly toasts = inject(ToastService);

  constructor() {
    let first = true;
    const subscription = inject(Router)
      .events.pipe(filter(event => event instanceof NavigationEnd))
      .subscribe(() => {
        if (this.toasts.current()?.undo) {
          this.toasts.dismiss();
        }
        if (first) {
          // The first screen keeps the focus where the browser puts it.
          first = false;
          return;
        }
        afterNextRender(() => this.focusTitle(), { injector: this.injector });
      });
    inject(DestroyRef).onDestroy(() => subscription.unsubscribe());
  }

  private focusTitle(): void {
    this.document.defaultView?.scrollTo(0, 0);
    this.document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true });
  }
}
