import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { DemoSyncService } from './features/demo/demo-sync.service';

/**
 * Root standalone application component hosting the Credi router outlet.
 */
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  template: `<router-outlet />`,
})
export class AppComponent {
  constructor() {
    inject(DemoSyncService).listen();
  }
}
