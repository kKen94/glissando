import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/** The shell: every screen is a route, so the shell only holds the outlet. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet],
  selector: 'gls-root',
  template: '<router-outlet />',
})
export class AppComponent {}
