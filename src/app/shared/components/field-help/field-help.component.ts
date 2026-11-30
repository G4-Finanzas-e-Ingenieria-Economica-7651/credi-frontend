import { Overlay, OverlayModule, OverlayRef } from '@angular/cdk/overlay';
import { TemplatePortal } from '@angular/cdk/portal';
import {
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
  TemplateRef,
  viewChild,
  ViewContainerRef,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

/**
 * Contextual field help trigger ("?") backed by an Angular CDK Overlay dark popover.
 * Meets the 44x44px accessible hit target requirement and supports Escape/backdrop dismissal.
 */
@Component({
  selector: 'app-field-help',
  standalone: true,
  imports: [OverlayModule],
  template: `
    <button
      #triggerBtn
      type="button"
      (click)="toggle()"
      [attr.aria-label]="'Ayuda sobre ' + title()"
      [attr.aria-expanded]="isOpen()"
      [attr.data-testid]="'help-btn-' + fieldKey()"
      class="group inline-flex items-center justify-center min-w-[44px] min-h-[44px] -my-2 -mr-2 rounded-full focus:outline-none focus-visible:outline-none"
    >
      <span
        class="inline-flex items-center justify-center w-[22px] h-[22px] rounded-full border text-[12px] font-bold transition-colors group-focus-visible:outline group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-emerald"
        [class.border-emerald]="isOpen()"
        [class.text-emerald]="isOpen()"
        [class.bg-emerald-soft]="isOpen()"
        [class.border-gray-300]="!isOpen()"
        [class.text-muted]="!isOpen()"
        [class.bg-white]="!isOpen()"
        aria-hidden="true"
      >
        ?
      </span>
    </button>

    <ng-template #popoverTpl>
      <div
        role="dialog"
        [attr.aria-label]="title()"
        [attr.data-testid]="'help-popover-' + fieldKey()"
        class="w-[280px] max-w-[calc(100vw-24px)] rounded-[10px] bg-ink text-white p-3.5 shadow-xl border border-gray-800"
      >
        <div class="flex items-start justify-between gap-2 mb-1">
          <p class="text-[13px] font-bold leading-snug text-white">{{ title() }}</p>
          <button
            type="button"
            (click)="close(true)"
            aria-label="Cerrar ayuda"
            [attr.data-testid]="'help-close-' + fieldKey()"
            class="min-w-[44px] min-h-[44px] -mt-2 -mr-2 inline-flex items-center justify-center text-gray-300 hover:text-white text-xs font-semibold px-2.5 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            Cerrar
          </button>
        </div>
        <p class="text-[12.5px] leading-relaxed text-gray-200">{{ description() }}</p>
      </div>
    </ng-template>
  `,
})
export class FieldHelpComponent {
  private readonly overlay = inject(Overlay);
  private readonly viewContainerRef = inject(ViewContainerRef);
  private readonly destroyRef = inject(DestroyRef);

  /** Short heading displayed at the top of the dark help popover. */
  public readonly title = input.required<string>();

  /** Exact contextual guidance and validation rules for the field. */
  public readonly description = input.required<string>();

  /** Semantic test identifier suffix (e.g. 'login-perfil'). */
  public readonly fieldKey = input.required<string>();

  /** Whether the CDK popover is currently visible. */
  public readonly isOpen = signal(false);

  private readonly triggerBtn = viewChild.required<ElementRef<HTMLButtonElement>>('triggerBtn');
  private readonly popoverTpl = viewChild.required<TemplateRef<unknown>>('popoverTpl');
  private overlayRef: OverlayRef | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.disposeOverlay();
    });
  }

  /**
   * Opens or closes the contextual help popover anchored to the "?" button.
   */
  public toggle(): void {
    if (this.isOpen()) {
      this.close(false);
    } else {
      this.open();
    }
  }

  /**
   * Closes the popover and optionally restores keyboard focus to the trigger button.
   *
   * @param restoreFocus Whether to focus the "?" button after dismissal.
   */
  public close(restoreFocus = false): void {
    this.disposeOverlay();
    this.isOpen.set(false);
    if (restoreFocus) {
      this.triggerBtn().nativeElement.focus();
    }
  }

  private open(): void {
    this.disposeOverlay();

    const positionStrategy = this.overlay
      .position()
      .flexibleConnectedTo(this.triggerBtn())
      .withViewportMargin(12)
      .withPositions([
        {
          originX: 'end',
          originY: 'bottom',
          overlayX: 'end',
          overlayY: 'top',
          offsetY: 6,
        },
        {
          originX: 'start',
          originY: 'bottom',
          overlayX: 'start',
          overlayY: 'top',
          offsetY: 6,
        },
        {
          originX: 'end',
          originY: 'top',
          overlayX: 'end',
          overlayY: 'bottom',
          offsetY: -6,
        },
      ]);

    this.overlayRef = this.overlay.create({
      positionStrategy,
      hasBackdrop: true,
      backdropClass: 'cdk-overlay-transparent-backdrop',
      scrollStrategy: this.overlay.scrollStrategies.reposition(),
      panelClass: 'credi-help-pane',
    });

    this.overlayRef
      .backdropClick()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.close(false));

    this.overlayRef
      .keydownEvents()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          this.close(true);
        }
      });

    const portal = new TemplatePortal(this.popoverTpl(), this.viewContainerRef);
    this.overlayRef.attach(portal);
    this.isOpen.set(true);
  }

  private disposeOverlay(): void {
    if (this.overlayRef) {
      this.overlayRef.dispose();
      this.overlayRef = null;
    }
  }
}
