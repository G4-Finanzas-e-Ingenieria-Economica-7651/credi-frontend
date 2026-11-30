import { Component, input, output } from '@angular/core';
import { OutlineIconComponent } from '../outline-icon/outline-icon.component';

/**
 * Reusable state presenter rendering explicit Loading, Empty (with cause and action), and Error (with retry) cards.
 */
@Component({
  selector: 'app-ui-state',
  standalone: true,
  imports: [OutlineIconComponent],
  template: `
    @if (mode() === 'loading') {
      <div
        role="status"
        aria-live="polite"
        [attr.data-testid]="testIdPrefix() + '-loading'"
        class="credi-card p-6 flex flex-col items-center justify-center text-center gap-3"
      >
        <app-outline-icon name="restore" [size]="26" class="text-emerald animate-spin"></app-outline-icon>
        <div class="space-y-1">
          <p class="text-sm font-semibold text-ink">{{ title() || 'Cargando informacion...' }}</p>
          @if (message()) {
            <p class="text-xs text-slate">{{ message() }}</p>
          }
        </div>
      </div>
    } @else if (mode() === 'empty') {
      <div
        [attr.data-testid]="testIdPrefix() + '-empty'"
        class="credi-card p-6 flex flex-col items-center justify-center text-center gap-3"
      >
        <div class="w-11 h-11 rounded-full bg-gray-100 flex items-center justify-center text-slate">
          <app-outline-icon name="info" [size]="22"></app-outline-icon>
        </div>
        <div class="space-y-1 max-w-md">
          <p class="text-sm font-bold text-ink">{{ title() || 'Sin registros por mostrar' }}</p>
          @if (message()) {
            <p class="text-xs text-slate leading-relaxed">{{ message() }}</p>
          }
        </div>
        @if (actionLabel()) {
          <button
            type="button"
            (click)="action.emit()"
            [attr.data-testid]="testIdPrefix() + '-empty-action'"
            class="credi-btn-secondary mt-1"
          >
            {{ actionLabel() }}
          </button>
        }
      </div>
    } @else {
      <div
        role="alert"
        [attr.data-testid]="testIdPrefix() + '-error'"
        class="rounded-[12px] border border-danger-border bg-danger-bg p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div class="flex items-start gap-3">
          <app-outline-icon name="warning" [size]="20" class="text-danger shrink-0 mt-0.5"></app-outline-icon>
          <div class="space-y-1">
            <p class="text-sm font-bold text-danger">{{ title() || 'No se pudo completar la operacion' }}</p>
            <p class="text-xs text-ink leading-relaxed">
              {{ message() || 'Ocurrio un error al consultar el servicio. Intenta nuevamente.' }}
            </p>
          </div>
        </div>
        <button
          type="button"
          (click)="action.emit()"
          [attr.data-testid]="testIdPrefix() + '-retry-btn'"
          class="credi-btn-secondary shrink-0 border-danger-border text-danger hover:bg-white"
        >
          <app-outline-icon name="restore" [size]="16"></app-outline-icon>
          <span>{{ actionLabel() || 'Reintentar' }}</span>
        </button>
      </div>
    }
  `,
})
export class UiStateComponent {
  /** Visual state variant to render. */
  public readonly mode = input.required<'loading' | 'empty' | 'error'>();

  /** Primary heading shown inside the state block. */
  public readonly title = input<string>('');

  /** Contextual cause, guidance, or error detail. */
  public readonly message = input<string>('');

  /** Optional CTA label for empty-state next action or error retry button. */
  public readonly actionLabel = input<string>('');

  /** Test ID prefix applied to state containers and action buttons. */
  public readonly testIdPrefix = input<string>('ui-state');

  /** Emitted when the user triggers the retry or empty next-step button. */
  public readonly action = output<void>();
}
