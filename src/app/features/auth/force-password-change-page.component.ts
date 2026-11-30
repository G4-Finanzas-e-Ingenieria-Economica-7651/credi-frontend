import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { extractErrorMessage } from '../../core/utils/format.util';
import { OutlineIconComponent } from '../../shared/components/outline-icon/outline-icon.component';
import {
  focusFirstInvalidControl,
  shouldShowControlError,
} from '../../shared/utils/form-validation.util';

const PASSWORD_POLICY_REGEX = /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

function passwordsMatchValidator(group: AbstractControl): ValidationErrors | null {
  const next = group.get('newPassword')?.value as string | undefined;
  const confirm = group.get('confirmPassword')?.value as string | undefined;
  if (!next || !confirm) {
    return null;
  }
  return next === confirm ? null : { mismatch: true };
}

function passwordDistinctValidator(group: AbstractControl): ValidationErrors | null {
  const current = group.get('currentPassword')?.value as string | undefined;
  const next = group.get('newPassword')?.value as string | undefined;
  if (!current || !next) {
    return null;
  }
  return current !== next ? null : { sameAsCurrent: true };
}

/**
 * Mandatory first-login password change page (/cambiar-clave) enforced when mustChangePassword is true.
 */
@Component({
  selector: 'app-force-password-change-page',
  standalone: true,
  imports: [ReactiveFormsModule, OutlineIconComponent],
  template: `
    <div class="min-h-dvh bg-paper text-ink flex flex-col items-center justify-center px-4 py-8">
      <a
        href="#main-content"
        class="visually-hidden inline-flex items-center px-4 py-2 bg-emerald text-white text-sm font-bold rounded-[8px] focus:fixed focus:top-3 focus:left-3 focus:z-50"
      >
        Ir al contenido principal
      </a>

      <main
        id="main-content"
        tabindex="-1"
        class="w-full max-w-[460px] credi-card p-6 sm:p-7 shadow-sm focus:outline-none"
      >
        <header class="flex items-center justify-between gap-3 mb-5">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-11 h-11 rounded-[12px] bg-emerald text-white font-extrabold text-xl flex items-center justify-center shrink-0">
              C
            </div>
            <div class="min-w-0">
              <p class="text-lg font-extrabold text-ink leading-tight">Credi</p>
              <p class="text-xs text-muted truncate">{{ user()?.email || 'Cambio de clave obligatorio' }}</p>
            </div>
          </div>
          <button
            type="button"
            (click)="logout()"
            data-testid="force-password-logout-btn"
            class="min-h-[44px] px-3 rounded-[10px] text-xs font-semibold text-slate hover:text-danger hover:bg-danger-bg transition-colors"
          >
            Cerrar sesión
          </button>
        </header>

        <div class="mb-5 space-y-2">
          <div class="inline-flex items-center gap-2 rounded-[8px] border border-grace-border bg-grace-bg px-3 py-1.5 text-xs font-bold text-grace-text">
            <app-outline-icon name="shield" [size]="15"></app-outline-icon>
            <span>Primer acceso con clave temporal</span>
          </div>
          <h1 class="text-[24px] font-extrabold text-ink tracking-tight leading-tight">
            Actualiza tu contraseña
          </h1>
          <p class="text-sm text-slate leading-relaxed">
            Por seguridad, debes reemplazar la contraseña temporal antes de ingresar a tu panel.
          </p>
        </div>

        @if (submitError()) {
          <div
            role="alert"
            data-testid="force-password-error-banner"
            class="mb-4 rounded-[10px] border border-danger-border bg-danger-bg p-3.5 flex items-start gap-2.5"
          >
            <app-outline-icon name="warning" [size]="18" class="text-danger shrink-0 mt-0.5"></app-outline-icon>
            <p class="text-xs sm:text-[13px] font-medium text-danger leading-snug">
              {{ submitError() }}
            </p>
          </div>
        }

        <form
          #forcePwdFormEl
          [formGroup]="passwordForm"
          (ngSubmit)="submitChange()"
          class="space-y-4"
          novalidate
        >
          <div>
            <label for="force-current-password" class="block text-sm font-semibold text-ink mb-1">
              Contraseña temporal o actual <span aria-hidden="true" class="text-danger">*</span>
            </label>
            <div class="credi-input-group" [class.field-invalid]="showControlError('currentPassword')">
              <span class="credi-input-group-addon">
                <app-outline-icon name="padlock" [size]="17"></app-outline-icon>
              </span>
              <input
                id="force-current-password"
                [type]="showCurrent() ? 'text' : 'password'"
                formControlName="currentPassword"
                autocomplete="current-password"
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
                placeholder="Ingresa tu clave temporal"
                data-testid="force-current-password-input"
                [attr.aria-invalid]="showControlError('currentPassword') ? 'true' : 'false'"
                [attr.aria-describedby]="showControlError('currentPassword') ? 'force-current-password-error' : null"
                class="credi-input-group-control"
              />
              <button
                type="button"
                (click)="showCurrent.set(!showCurrent())"
                [attr.aria-pressed]="showCurrent()"
                [attr.aria-label]="showCurrent() ? 'Ocultar clave actual' : 'Mostrar clave actual'"
                data-testid="force-current-password-toggle"
                class="credi-input-group-btn"
              >
                <app-outline-icon [name]="showCurrent() ? 'hidden' : 'eye'" [size]="18"></app-outline-icon>
              </button>
            </div>
            @if (showControlError('currentPassword')) {
              <p
                id="force-current-password-error"
                role="alert"
                data-testid="force-current-password-error"
                class="text-xs text-danger mt-1"
              >
                Ingresa tu contraseña temporal o actual.
              </p>
            }
          </div>

          <div>
            <label for="force-new-password" class="block text-sm font-semibold text-ink mb-1">
              Nueva contraseña <span aria-hidden="true" class="text-danger">*</span>
            </label>
            <p id="force-new-password-hint" class="text-xs text-muted mb-1">
              Mínimo 8 caracteres, con mayúscula, número y símbolo.
            </p>
            <div
              class="credi-input-group"
              [class.field-invalid]="showControlError('newPassword') || showDistinctError()"
            >
              <span class="credi-input-group-addon">
                <app-outline-icon name="key" [size]="17"></app-outline-icon>
              </span>
              <input
                id="force-new-password"
                [type]="showNew() ? 'text' : 'password'"
                formControlName="newPassword"
                autocomplete="new-password"
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
                placeholder="Crea una clave segura"
                data-testid="force-new-password-input"
                [attr.aria-invalid]="showControlError('newPassword') || showDistinctError() ? 'true' : 'false'"
                [attr.aria-describedby]="
                  showControlError('newPassword') || showDistinctError()
                    ? 'force-new-password-hint force-new-password-error'
                    : 'force-new-password-hint'
                "
                class="credi-input-group-control"
              />
              <button
                type="button"
                (click)="showNew.set(!showNew())"
                [attr.aria-pressed]="showNew()"
                [attr.aria-label]="showNew() ? 'Ocultar nueva clave' : 'Mostrar nueva clave'"
                data-testid="force-new-password-toggle"
                class="credi-input-group-btn"
              >
                <app-outline-icon [name]="showNew() ? 'hidden' : 'eye'" [size]="18"></app-outline-icon>
              </button>
            </div>
            @if (showControlError('newPassword')) {
              <p
                id="force-new-password-error"
                role="alert"
                data-testid="force-new-password-error"
                class="text-xs text-danger mt-1"
              >
                Debe tener al menos 8 caracteres, con mayúscula, número y símbolo.
              </p>
            } @else if (showDistinctError()) {
              <p
                id="force-new-password-error"
                role="alert"
                data-testid="force-new-password-error"
                class="text-xs text-danger mt-1"
              >
                La nueva contraseña debe ser distinta a la temporal.
              </p>
            }
          </div>

          <div>
            <label for="force-confirm-password" class="block text-sm font-semibold text-ink mb-1">
              Confirmar nueva contraseña <span aria-hidden="true" class="text-danger">*</span>
            </label>
            <div
              class="credi-input-group"
              [class.field-invalid]="showControlError('confirmPassword') || showMismatchError()"
            >
              <span class="credi-input-group-addon">
                <app-outline-icon name="checkmark" [size]="17"></app-outline-icon>
              </span>
              <input
                id="force-confirm-password"
                [type]="showConfirm() ? 'text' : 'password'"
                formControlName="confirmPassword"
                autocomplete="new-password"
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
                placeholder="Repite tu nueva clave"
                data-testid="force-confirm-password-input"
                [attr.aria-invalid]="showControlError('confirmPassword') || showMismatchError() ? 'true' : 'false'"
                [attr.aria-describedby]="
                  showControlError('confirmPassword') || showMismatchError()
                    ? 'force-confirm-password-error'
                    : null
                "
                class="credi-input-group-control"
              />
              <button
                type="button"
                (click)="showConfirm.set(!showConfirm())"
                [attr.aria-pressed]="showConfirm()"
                [attr.aria-label]="showConfirm() ? 'Ocultar confirmacion' : 'Mostrar confirmacion'"
                data-testid="force-confirm-password-toggle"
                class="credi-input-group-btn"
              >
                <app-outline-icon [name]="showConfirm() ? 'hidden' : 'eye'" [size]="18"></app-outline-icon>
              </button>
            </div>
            @if (showControlError('confirmPassword')) {
              <p
                id="force-confirm-password-error"
                role="alert"
                data-testid="force-confirm-password-error"
                class="text-xs text-danger mt-1"
              >
                Confirma tu nueva contraseña.
              </p>
            } @else if (showMismatchError()) {
              <p
                id="force-confirm-password-error"
                role="alert"
                data-testid="force-confirm-password-error"
                class="text-xs text-danger mt-1"
              >
                La confirmación no coincide con la nueva contraseña.
              </p>
            }
          </div>

          <button
            type="submit"
            [disabled]="submitting()"
            data-testid="force-password-submit-btn"
            class="credi-btn-primary w-full min-h-[48px] text-[15px]"
          >
            {{ submitting() ? 'Guardando nueva clave...' : 'Guardar y continuar' }}
          </button>
        </form>
      </main>
    </div>
  `,
})
export class ForcePasswordChangePageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  public readonly user = this.authService.user;
  public readonly submitted = signal(false);
  public readonly submitting = signal(false);
  public readonly submitError = signal<string | null>(null);
  public readonly showCurrent = signal(false);
  public readonly showNew = signal(false);
  public readonly showConfirm = signal(false);

  private readonly formElRef = viewChild<ElementRef<HTMLFormElement>>('forcePwdFormEl');

  public readonly passwordForm = this.fb.nonNullable.group(
    {
      currentPassword: ['', [Validators.required]],
      newPassword: ['', [Validators.required, Validators.pattern(PASSWORD_POLICY_REGEX)]],
      confirmPassword: ['', [Validators.required]],
    },
    { validators: [passwordsMatchValidator, passwordDistinctValidator] },
  );

  public showControlError(name: 'currentPassword' | 'newPassword' | 'confirmPassword'): boolean {
    return shouldShowControlError(this.passwordForm.controls[name], this.submitted());
  }

  public showMismatchError(): boolean {
    const confirmCtrl = this.passwordForm.controls.confirmPassword;
    return (
      Boolean(this.passwordForm.hasError('mismatch')) &&
      (this.submitted() || confirmCtrl.touched)
    );
  }

  public showDistinctError(): boolean {
    const newCtrl = this.passwordForm.controls.newPassword;
    return (
      Boolean(this.passwordForm.hasError('sameAsCurrent')) &&
      (this.submitted() || newCtrl.touched)
    );
  }

  /**
   * Validates and submits the mandatory password replacement to POST /api/auth/change-password.
   */
  public submitChange(): void {
    this.submitted.set(true);
    this.submitError.set(null);

    if (this.passwordForm.invalid) {
      queueMicrotask(() => {
        focusFirstInvalidControl(this.formElRef()?.nativeElement);
      });
      return;
    }

    const { currentPassword, newPassword } = this.passwordForm.getRawValue();
    this.submitting.set(true);

    this.authService.changePassword({ currentPassword, newPassword }).subscribe({
      next: () => {
        this.submitting.set(false);
        const currentRole = this.authService.role();
        const target = currentRole ? this.authService.getDefaultRouteForRole(currentRole) : '/login';
        void this.router.navigate([target]);
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        this.submitError.set(
          extractErrorMessage(err, 'No se pudo actualizar la contraseña. Verifica tu clave actual.'),
        );
      },
    });
  }

  /**
   * Signs out and returns to /login.
   */
  public logout(): void {
    this.authService.logout(true);
  }
}
