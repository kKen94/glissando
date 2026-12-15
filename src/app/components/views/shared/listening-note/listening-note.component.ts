import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import type { Screen } from '@models';
import { ListeningService, SpotifyAuthService, ToastService } from '@services';

import { ConsentComponent } from '../consent/consent.component';

/**
 * Where the reading of the person's listening on Spotify stands, when it needs them or makes them wait: the permission
 * to give, with the consent line, as giving it signs in to Spotify again; the reading in progress; or a failure to
 * retry. Once the listening is read, the screen shows what it understood in its own way, so this shows nothing. A note
 * starts the reading it would wait for, so its wheel always stands for a reading under way.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  imports: [ConsentComponent, TranslatePipe],
  selector: 'gls-listening-note',
  templateUrl: './listening-note.component.html',
})
export class ListeningNoteComponent {
  /** The screen to come back to after giving the permission on Spotify. */
  readonly returnTo = input.required<Screen>();

  protected readonly listening = inject(ListeningService);
  private readonly auth = inject(SpotifyAuthService);
  private readonly toasts = inject(ToastService);
  protected readonly busy = signal(false);

  constructor() {
    void this.listening.ensure();
  }

  protected async allow(): Promise<void> {
    this.busy.set(true);
    try {
      await this.auth.signIn(this.returnTo());
    } catch {
      this.busy.set(false);
      this.toasts.show({ text: 'connect.unavailable' });
    }
  }

  protected retry(): void {
    void this.listening.retry();
  }
}
