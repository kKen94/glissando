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

import { InstalledAppService, ListeningService, ToastService } from '@services';

import { FaceGradientsComponent } from '../shared/face-gradients/face-gradients.component';
import { ToastComponent } from '../shared/toast/toast.component';
import { TopBarComponent } from '../shared/top-bar/top-bar.component';

/**
 * The frame of every screen: the top bar, the screen, and the message at the bottom, with the gradients that paint the
 * faces of all three. After a change of screen the
 * page goes back to the top and the focus moves to the new title, so a screen reader reads where the person is. A
 * message with an undo goes away with its screen: what it would undo is no longer there. The person's listening on
 * Spotify is read as the page opens, when a connection allows it, so the screens that use it find it ready; a new
 * connection reads it from the connect screen. The installed app starts to keep its copy here too, once its first
 * files have come.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'app' },
  imports: [FaceGradientsComponent, RouterOutlet, ToastComponent, TopBarComponent],
  selector: 'gls-shell',
  template: '<svg gls-face-gradients></svg><gls-top-bar /><router-outlet /><gls-toast />',
})
export class ShellComponent {
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly toasts = inject(ToastService);
  private readonly listening = inject(ListeningService);

  constructor() {
    void this.listening.ensure();
    void inject(InstalledAppService).keepCopy();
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
