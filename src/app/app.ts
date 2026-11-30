import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/**
 * Root standalone application component hosting the Credi router outlet.
 */
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  template: `<router-outlet />`,
})
export class AppComponent {}
