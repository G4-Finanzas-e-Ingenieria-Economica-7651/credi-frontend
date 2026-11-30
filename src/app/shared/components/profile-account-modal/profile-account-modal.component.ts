import { Component, ElementRef, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { LifecycleApiService } from '../../../core/api/lifecycle-api.service';
import {
  AccountProfileResponse,
  DeactivationRequestResponse,
} from '../../../core/models/lifecycle.models';
import { extractErrorMessage, formatCurrency } from '../../../core/utils/format.util';
import {
  finishDialogOutsidePointer,
  startDialogOutsidePointer,
  syncNativeDialogOpen,
} from '../../utils/dialog.util';
import {
  focusFirstInvalidControl,
  shouldShowControlError,
} from '../../utils/form-validation.util';
import { OutlineIconComponent } from '../outline-icon/outline-icon.component';
import { UiStateComponent } from '../ui-state/ui-state.component';

/**
 * Self-service authenticated account modal exposing editable profile, Ley N. 29733 data notice,
 * live pending obligations check, and debt-guarded closure request flow.
 */
@Component({
  selector: 'app-profile-account-modal',
  standalone: true,
  imports: [ReactiveFormsModule, OutlineIconComponent, UiStateComponent],
  template: `
    <dialog
      #profileDialog
      [attr.closedby]="'any'"
      aria-labelledby="profile-account-title"
      data-testid="profile-account-dialog"
      (close)="onNativeClose()"
      (pointerdown)="onPointerDown($event)"
      (pointerup)="onPointerUp($event)"
      class="credi-dialog credi-dialog-lg"
    >
      <div class="flex items-center justify-between px-5 py-4 border-b border-border bg-paper shrink-0">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="w-9 h-9 rounded-[10px] bg-emerald-soft text-emerald flex items-center justify-center shrink-0">
            <app-outline-icon name="user" [size]="18"></app-outline-icon>
          </div>
          <div class="min-w-0">
            <h2 id="profile-account-title" class="text-base font-bold text-ink truncate">
              Mi perfil y derechos de cuenta
            </h2>
            <p class="text-xs text-slate truncate">
              Datos personales, privacidad y solicitud de baja
            </p>
          </div>
        </div>
        <button
          type="button"
          (click)="close()"
          aria-label="Cerrar perfil de cuenta"
          data-testid="profile-account-close-btn"
          class="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[10px] text-slate hover:bg-gray-100"
        >
          <app-outline-icon name="close" [size]="20"></app-outline-icon>
        </button>
      </div>

      <div class="p-5 space-y-5 overflow-y-auto">
        @if (loadState() === 'loading') {
          <app-ui-state mode="loading" title="Cargando datos de tu cuenta..." testIdPrefix="profile-account" />
        } @else if (loadState() === 'error') {
          <app-ui-state
            mode="error"
            title="No se pudo cargar tu perfil"
            [message]="loadError()"
            testIdPrefix="profile-account"
            (action)="loadProfile()"
          />
        } @else if (profile(); as prof) {
          <!-- Account Identity Summary -->
          <div class="rounded-[12px] border border-border bg-paper p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <div>
              <p class="text-muted">Usuario / correo</p>
              <p class="font-bold text-ink truncate">{{ prof.identifier || prof.email }}</p>
            </div>
            <div>
              <p class="text-muted">Contexto</p>
              <p class="font-bold text-ink truncate">
                {{ prof.storeName || 'Plataforma Credi' }}
                @if (prof.documentNumber) {
                  · Doc. <span class="tabular-nums">{{ prof.documentNumber }}</span>
                }
              </p>
            </div>
          </div>

          <!-- Editable Profile Form -->
          <section aria-labelledby="profile-edit-heading" class="space-y-3">
            <h3 id="profile-edit-heading" class="text-sm font-extrabold text-ink">
              Datos de contacto
            </h3>

            @if (saveError()) {
              <div
                role="alert"
                data-testid="profile-save-error"
                class="rounded-[10px] border border-danger-border bg-danger-bg p-3 text-xs font-medium text-danger"
              >
                {{ saveError() }}
              </div>
            }
            @if (saveSuccess()) {
              <div
                role="status"
                data-testid="profile-save-success"
                class="rounded-[10px] border border-emerald-ring bg-emerald-soft p-3 text-xs font-semibold text-emerald"
              >
                {{ saveSuccess() }}
              </div>
            }

            <form
              #profileFormEl
              [formGroup]="profileForm"
              (ngSubmit)="saveProfile()"
              class="space-y-3"
              novalidate
            >
              <div>
                <label for="profile-fullname" class="block text-sm font-semibold text-ink mb-1">
                  Nombre completo <span aria-hidden="true" class="text-danger">*</span>
                </label>
                <input
                  id="profile-fullname"
                  type="text"
                  data-dialog-autofocus
                  required
                  maxlength="150"
                  autocomplete="name"
                  formControlName="fullName"
                  data-testid="profile-fullname-input"
                  [attr.aria-invalid]="showProfileError('fullName') ? 'true' : 'false'"
                  [attr.aria-describedby]="showProfileError('fullName') ? 'profile-fullname-error' : null"
                  class="credi-input"
                  [class.border-danger]="showProfileError('fullName')"
                />
                @if (showProfileError('fullName')) {
                  <p id="profile-fullname-error" class="text-xs text-danger mt-1">
                    Error: ingresa tu nombre completo.
                  </p>
                }
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label for="profile-phone" class="block text-sm font-semibold text-ink mb-1">
                    Teléfono <span aria-hidden="true" class="text-danger">*</span>
                  </label>
                  <input
                    id="profile-phone"
                    type="tel"
                    required
                    maxlength="20"
                    autocomplete="tel"
                    formControlName="phone"
                    data-testid="profile-phone-input"
                    [attr.aria-invalid]="showProfileError('phone') ? 'true' : 'false'"
                    [attr.aria-describedby]="showProfileError('phone') ? 'profile-phone-error' : null"
                    class="credi-input tabular-nums"
                    [class.border-danger]="showProfileError('phone')"
                  />
                  @if (showProfileError('phone')) {
                    <p id="profile-phone-error" class="text-xs text-danger mt-1">
                      Error: ingresa un teléfono válido (mín. 9 caracteres).
                    </p>
                  }
                </div>

                <div>
                  <label for="profile-address" class="block text-sm font-semibold text-ink mb-1">
                    Dirección <span aria-hidden="true" class="text-danger">*</span>
                  </label>
                  <input
                    id="profile-address"
                    type="text"
                    required
                    maxlength="250"
                    autocomplete="street-address"
                    formControlName="address"
                    data-testid="profile-address-input"
                    [attr.aria-invalid]="showProfileError('address') ? 'true' : 'false'"
                    [attr.aria-describedby]="showProfileError('address') ? 'profile-address-error' : null"
                    class="credi-input"
                    [class.border-danger]="showProfileError('address')"
                  />
                  @if (showProfileError('address')) {
                    <p id="profile-address-error" class="text-xs text-danger mt-1">
                      Error: ingresa tu dirección actual.
                    </p>
                  }
                </div>
              </div>

              <div class="flex justify-end">
                <button
                  type="submit"
                  [attr.aria-busy]="saving()"
                  data-testid="profile-save-btn"
                  class="credi-btn-primary"
                >
                  {{ saving() ? 'Guardando...' : 'Guardar cambios' }}
                </button>
              </div>
            </form>
          </section>

          <!-- Privacy Rights & Obligations Section -->
          <section
            aria-labelledby="profile-privacy-heading"
            data-testid="profile-privacy-obligations"
            class="rounded-[12px] border border-border bg-paper p-4 space-y-2.5"
          >
            <div class="flex items-center justify-between gap-2">
              <h3 id="profile-privacy-heading" class="text-sm font-extrabold text-ink flex items-center gap-2">
                <app-outline-icon name="shield" [size]="16" class="text-emerald"></app-outline-icon>
                <span>Privacidad y obligaciones pendientes</span>
              </h3>
              <span
                data-testid="profile-pending-obligations"
                class="px-2.5 py-1 rounded-[6px] text-xs font-extrabold tabular-nums"
                [class.bg-emerald-soft]="prof.pendingObligationsAmount <= 0"
                [class.text-emerald]="prof.pendingObligationsAmount <= 0"
                [class.bg-grace-bg]="prof.pendingObligationsAmount > 0"
                [class.text-grace-text]="prof.pendingObligationsAmount > 0"
              >
                Obligaciones: {{ formatMoney(prof.pendingObligationsAmount, prof.currency) }}
              </span>
            </div>
            <p class="text-xs text-slate leading-relaxed" data-testid="profile-retention-notice">
              {{ prof.dataRetentionNotice }}
            </p>
          </section>

          <!-- Debt-Guarded Account Closure Request Section -->
          <section
            aria-labelledby="profile-closure-heading"
            data-testid="profile-closure-section"
            class="rounded-[12px] border border-border p-4 space-y-3"
          >
            <h3 id="profile-closure-heading" class="text-sm font-extrabold text-ink">
              Solicitud de baja de cuenta
            </h3>

            @if (closureSuccess(); as doneClosure) {
              <div
                data-testid="profile-closure-success-banner"
                class="rounded-[10px] border border-emerald-ring bg-emerald-soft p-3.5 text-xs text-ink space-y-1"
              >
                <p class="font-bold text-emerald">{{ doneClosure.message }}</p>
                <p>
                  Código de seguimiento:
                  <code
                    data-testid="profile-closure-tracking-code"
                    class="ml-1 px-2 py-0.5 rounded bg-white border border-emerald-ring font-mono font-bold text-ink tabular-nums"
                  >
                    {{ doneClosure.trackingCode }}
                  </code>
                </p>
                <p class="text-slate tabular-nums">Plazo de atención: {{ doneClosure.slaHours }} h.</p>
              </div>
            } @else if (prof.activeClosureTrackingCode) {
              <div
                data-testid="profile-closure-active-banner"
                class="rounded-[10px] border border-emerald-ring bg-emerald-soft p-3.5 text-xs text-ink space-y-1"
              >
                <p class="font-bold text-emerald">Ya tienes una solicitud de baja en curso.</p>
                <p>
                  Código de seguimiento:
                  <code
                    data-testid="profile-closure-tracking-code"
                    class="ml-1 px-2 py-0.5 rounded bg-white border border-emerald-ring font-mono font-bold text-ink tabular-nums"
                  >
                    {{ prof.activeClosureTrackingCode }}
                  </code>
                </p>
              </div>
            } @else if (!prof.canRequestClosure) {
              <div
                role="alert"
                data-testid="profile-closure-blocked-banner"
                class="rounded-[10px] border border-danger-border bg-danger-bg p-3.5 flex items-start gap-2.5 text-xs text-danger"
              >
                <app-outline-icon name="warning" [size]="18" class="shrink-0 mt-0.5"></app-outline-icon>
                <p class="font-medium leading-relaxed">
                  {{ prof.blockingReason || 'No es posible solicitar la baja mientras existan obligaciones pendientes.' }}
                </p>
              </div>
              <div class="flex justify-end">
                <button
                  type="button"
                  disabled
                  data-testid="profile-closure-submit-btn"
                  class="credi-btn-secondary text-xs"
                >
                  Solicitar baja de cuenta
                </button>
              </div>
            } @else {
              @if (closureError()) {
                <div
                  role="alert"
                  data-testid="profile-closure-error"
                  class="rounded-[10px] border border-danger-border bg-danger-bg p-3 text-xs font-medium text-danger"
                >
                  {{ closureError() }}
                </div>
              }

              <form [formGroup]="closureForm" (ngSubmit)="submitClosure()" class="space-y-3" novalidate>
                <div>
                  <label for="profile-closure-reason" class="block text-xs font-semibold text-ink mb-1">
                    Motivo de la solicitud <span aria-hidden="true" class="text-danger">*</span>
                  </label>
                  <input
                    id="profile-closure-reason"
                    type="text"
                    maxlength="300"
                    required
                    formControlName="reason"
                    placeholder="Ejemplo: Ya no opero con esta línea de crédito"
                    data-testid="profile-closure-reason-input"
                    [attr.aria-invalid]="showClosureError() ? 'true' : 'false'"
                    [attr.aria-describedby]="showClosureError() ? 'profile-closure-reason-error' : null"
                    class="credi-input"
                  />
                  @if (showClosureError()) {
                    <p id="profile-closure-reason-error" class="text-xs text-danger mt-1">
                      Error: indica el motivo de tu solicitud de baja.
                    </p>
                  }
                </div>

                <div class="flex justify-end">
                  <button
                    type="submit"
                    [disabled]="closureSubmitting()"
                    data-testid="profile-closure-submit-btn"
                    class="credi-btn-secondary text-danger border-danger-border hover:bg-danger-bg"
                  >
                    {{ closureSubmitting() ? 'Registrando...' : 'Solicitar baja de cuenta' }}
                  </button>
                </div>
              </form>
            }
          </section>
        }
      </div>
    </dialog>
  `,
})
export class ProfileAccountModalComponent {
  private readonly fb = inject(FormBuilder);
  private readonly lifecycleApi = inject(LifecycleApiService);

  public readonly isOpen = input.required<boolean>();
  public readonly closed = output<void>();

  public readonly loadState = signal<'loading' | 'ready' | 'error'>('loading');
  public readonly loadError = signal('');
  public readonly profile = signal<AccountProfileResponse | null>(null);

  public readonly profileSubmitted = signal(false);
  public readonly saving = signal(false);
  public readonly saveError = signal<string | null>(null);
  public readonly saveSuccess = signal<string | null>(null);

  public readonly closureSubmitted = signal(false);
  public readonly closureSubmitting = signal(false);
  public readonly closureError = signal<string | null>(null);
  public readonly closureSuccess = signal<DeactivationRequestResponse | null>(null);

  private readonly dialogRef = viewChild<ElementRef<HTMLDialogElement>>('profileDialog');
  private readonly profileFormElRef = viewChild<ElementRef<HTMLFormElement>>('profileFormEl');
  private startedOutside = false;

  public readonly profileForm = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.maxLength(150)]],
    phone: ['', [Validators.required, Validators.minLength(9), Validators.maxLength(20)]],
    address: ['', [Validators.required, Validators.maxLength(250)]],
  });

  public readonly closureForm = this.fb.nonNullable.group({
    reason: ['', [Validators.required, Validators.maxLength(300)]],
  });

  constructor() {
    effect(() => {
      const open = this.isOpen();
      syncNativeDialogOpen(this.dialogRef()?.nativeElement, open);
      if (open) {
        this.loadProfile();
      }
    });

    effect(() => {
      const open = this.isOpen();
      const ready = this.loadState() === 'ready';
      if (open && ready) {
        queueMicrotask(() => {
          const fullNameInput =
            this.dialogRef()?.nativeElement.querySelector<HTMLElement>('#profile-fullname');
          fullNameInput?.focus();
        });
      }
    });
  }

  /**
   * Loads GET /api/account/me when the modal opens.
   */
  public loadProfile(): void {
    this.loadState.set('loading');
    this.loadError.set('');
    this.saveError.set(null);
    this.saveSuccess.set(null);
    this.closureError.set(null);

    this.lifecycleApi.getMyProfile().subscribe({
      next: (res) => {
        this.profile.set(res);
        this.profileForm.reset({
          fullName: res.fullName ?? '',
          phone: res.phone ?? '',
          address: res.address ?? '',
        });
        this.profileSubmitted.set(false);
        this.closureSubmitted.set(false);
        this.loadState.set('ready');
      },
      error: (err: unknown) => {
        this.loadError.set(
          extractErrorMessage(err, 'No se pudo obtener la información de tu cuenta.'),
        );
        this.loadState.set('error');
      },
    });
  }

  public showProfileError(name: keyof typeof this.profileForm.controls): boolean {
    return shouldShowControlError(this.profileForm.controls[name], this.profileSubmitted());
  }

  public showClosureError(): boolean {
    return shouldShowControlError(this.closureForm.controls.reason, this.closureSubmitted());
  }

  /**
   * Saves updated contact fields via PUT /api/account/me.
   */
  public saveProfile(): void {
    if (this.saving()) {
      return;
    }
    this.profileSubmitted.set(true);
    this.saveError.set(null);
    this.saveSuccess.set(null);

    if (this.profileForm.invalid) {
      this.saveError.set('Completa los campos obligatorios antes de guardar.');
      queueMicrotask(() => {
        focusFirstInvalidControl(this.profileFormElRef()?.nativeElement);
      });
      return;
    }

    const raw = this.profileForm.getRawValue();
    this.saving.set(true);

    this.lifecycleApi
      .updateMyProfile({
        fullName: raw.fullName.trim(),
        phone: raw.phone.trim(),
        address: raw.address.trim(),
      })
      .subscribe({
        next: (updated) => {
          this.saving.set(false);
          this.profile.set(updated);
          this.saveSuccess.set('Datos de perfil actualizados correctamente.');
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.saveError.set(
            extractErrorMessage(err, 'No se pudo actualizar tu perfil.'),
          );
        },
      });
  }

  /**
   * Submits an account deactivation request to POST /api/account/me/deactivation-request.
   */
  public submitClosure(): void {
    if (this.closureSubmitting()) {
      return;
    }
    this.closureSubmitted.set(true);
    this.closureError.set(null);

    if (this.closureForm.invalid) {
      return;
    }

    this.closureSubmitting.set(true);
    const reason = this.closureForm.controls.reason.value.trim();

    this.lifecycleApi.requestAccountDeactivation({ reason }).subscribe({
      next: (res) => {
        this.closureSubmitting.set(false);
        this.closureSuccess.set(res);
      },
      error: (err: unknown) => {
        this.closureSubmitting.set(false);
        this.closureError.set(
          extractErrorMessage(err, 'No se pudo registrar la solicitud de baja.'),
        );
      },
    });
  }

  public formatMoney(amount: number, currency: 'PEN' | 'USD' = 'PEN'): string {
    return formatCurrency(amount, currency);
  }

  public close(): void {
    this.closed.emit();
  }

  public onNativeClose(): void {
    if (this.isOpen()) {
      this.closed.emit();
    }
  }

  public onPointerDown(event: PointerEvent): void {
    const dialog = this.dialogRef()?.nativeElement;
    if (dialog) {
      this.startedOutside = startDialogOutsidePointer(event, dialog);
    }
  }

  public onPointerUp(event: PointerEvent): void {
    const dialog = this.dialogRef()?.nativeElement;
    if (dialog && finishDialogOutsidePointer(this.startedOutside, event, dialog)) {
      this.closed.emit();
    }
    this.startedOutside = false;
  }
}
