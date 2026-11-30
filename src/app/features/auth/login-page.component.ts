import { Component, ElementRef, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LifecycleApiService } from '../../core/api/lifecycle-api.service';
import { AuthService } from '../../core/auth/auth.service';
import { UserRole } from '../../core/models/domain.models';
import {
  PublicAccountRequestStatus,
  RecoverPasswordTrackingResponse,
  StoreAffiliationStatusResponse,
} from '../../core/models/lifecycle.models';
import { extractErrorMessage, formatDateTimeDDMMYYYY } from '../../core/utils/format.util';
import { FieldHelpComponent } from '../../shared/components/field-help/field-help.component';
import { HelpCenterModalComponent } from '../../shared/components/help-center-modal/help-center-modal.component';
import { OutlineIconComponent } from '../../shared/components/outline-icon/outline-icon.component';
import {
  finishDialogOutsidePointer,
  startDialogOutsidePointer,
  syncNativeDialogOpen,
} from '../../shared/utils/dialog.util';
import {
  focusFirstInvalidControl,
  shouldShowControlError,
} from '../../shared/utils/form-validation.util';

interface DemoAccountPreset {
  label: string;
  profile: UserRole;
  identifier: string;
  password: string;
  note: string;
}

const DEMO_ACCOUNTS: DemoAccountPreset[] = [
  {
    label: 'Bodega Don José (Tienda)',
    profile: 'ADMIN_NEGOCIO',
    identifier: 'admin@donjose.pe',
    password: 'TiendaDonJose2026!',
    note: 'Dueño de tienda · Clientes, Catálogo, POS, Corte y Cobranza',
  },
  {
    label: 'María Mendoza (Cliente · Con atraso)',
    profile: 'CLIENTE',
    identifier: 'maria.mendoza',
    password: 'ClienteMaria2026!',
    note: 'CLI-001 · Mora 5 días · Total S/ 142.85',
  },
  {
    label: 'Carlos Ramos (Cliente · Al día)',
    profile: 'CLIENTE',
    identifier: 'carlos.ramos',
    password: 'ClienteCarlos2026!',
    note: 'CLI-002 · Corte 25/10 pagado · Disponible S/ 800.00',
  },
  {
    label: 'Jorge Benítez (Cliente · Bloqueado)',
    profile: 'CLIENTE',
    identifier: 'jorge.benitez',
    password: 'ClienteJorge2026!',
    note: 'CLI-003 · Lista vencida 05/09 · Bloqueado',
  },
  {
    label: 'Admin. sistema Credi',
    profile: 'ADMIN_SISTEMA',
    identifier: 'admin@credi.pe',
    password: 'AdminCredi2026!',
    note: 'Gestión de tiendas, usuarios, topes BCRP y auditoría',
  },
];

/**
 * Screen 1: Unified multi-profile login screen matching Figure 1 and Table 21 contextual help.
 */
@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    OutlineIconComponent,
    FieldHelpComponent,
    HelpCenterModalComponent,
  ],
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
        class="w-full flex flex-col items-center focus:outline-none"
      >
      <div class="w-full max-w-[440px] credi-card p-6 sm:p-7 shadow-sm">
        <!-- Brand Header -->
        <header class="flex items-center justify-between gap-3 mb-6">
          <div class="flex items-center gap-3">
            <div class="w-11 h-11 rounded-[12px] bg-emerald text-white font-extrabold text-xl flex items-center justify-center shrink-0">
              C
            </div>
            <div>
              <p class="text-lg font-extrabold text-ink leading-tight">Credi</p>
              <p class="text-xs text-muted">Finanzas de barrio</p>
            </div>
          </div>
          <button
            type="button"
            (click)="helpModalOpen.set(true)"
            data-testid="login-help-center-btn"
            class="min-h-[44px] px-3 rounded-[10px] text-sm font-semibold text-emerald hover:bg-emerald-soft transition-colors"
          >
            Ayuda
          </button>
        </header>

        <!-- Heading -->
        <div class="mb-6">
          <h1 class="text-[26px] font-extrabold text-ink tracking-tight leading-tight">
            Iniciar sesión
          </h1>
          <p class="text-sm text-slate mt-1.5 leading-relaxed">
            Ingresa con las credenciales que te asignó tu tienda o el administrador.
          </p>
        </div>

        @if (sessionExpiredMessage()) {
          <div
            role="alert"
            data-testid="login-session-expired-banner"
            class="mb-5 rounded-[10px] border border-grace-border bg-grace-bg p-3.5 flex items-start gap-2.5"
          >
            <app-outline-icon name="clock" [size]="18" class="text-grace-text shrink-0 mt-0.5"></app-outline-icon>
            <p class="text-xs sm:text-[13px] font-medium text-grace-text leading-snug">
              {{ sessionExpiredMessage() }}
            </p>
          </div>
        }

        @if (errorMessage()) {
          <div
            role="alert"
            data-testid="login-error-banner"
            class="mb-5 rounded-[10px] border border-danger-border bg-danger-bg p-3.5 flex items-start gap-2.5"
          >
            <app-outline-icon name="warning" [size]="18" class="text-danger shrink-0 mt-0.5"></app-outline-icon>
            <p class="text-xs sm:text-[13px] font-medium text-danger leading-snug">
              {{ errorMessage() }}
            </p>
          </div>
        }

        <form #loginFormEl [formGroup]="loginForm" (ngSubmit)="submitLogin()" class="space-y-4" novalidate>
          <!-- Profile Segmented Tabs -->
          <div>
            <div class="flex items-center justify-between mb-1.5">
              <span id="profile-label" class="text-sm font-semibold text-ink">Perfil</span>
              <app-field-help
                title="Perfil"
                description="Tienda: dueño o encargado del negocio. Cliente: casero que consulta su deuda. Admin.: da de alta o de baja a las tiendas."
                fieldKey="login-perfil"
              />
            </div>

            <div
              role="tablist"
              aria-labelledby="profile-label"
              class="grid grid-cols-3 gap-1 p-1 rounded-[12px] bg-gray-100 border border-border"
            >
              <button
                type="button"
                role="tab"
                [attr.aria-selected]="selectedProfile() === 'ADMIN_NEGOCIO'"
                (click)="selectProfile('ADMIN_NEGOCIO')"
                data-testid="login-profile-store"
                class="min-h-[44px] rounded-[9px] text-sm font-semibold transition-all"
                [class.bg-white]="selectedProfile() === 'ADMIN_NEGOCIO'"
                [class.text-emerald]="selectedProfile() === 'ADMIN_NEGOCIO'"
                [class.shadow-sm]="selectedProfile() === 'ADMIN_NEGOCIO'"
                [class.text-slate]="selectedProfile() !== 'ADMIN_NEGOCIO'"
              >
                Tienda
              </button>
              <button
                type="button"
                role="tab"
                [attr.aria-selected]="selectedProfile() === 'CLIENTE'"
                (click)="selectProfile('CLIENTE')"
                data-testid="login-profile-client"
                class="min-h-[44px] rounded-[9px] text-sm font-semibold transition-all"
                [class.bg-white]="selectedProfile() === 'CLIENTE'"
                [class.text-emerald]="selectedProfile() === 'CLIENTE'"
                [class.shadow-sm]="selectedProfile() === 'CLIENTE'"
                [class.text-slate]="selectedProfile() !== 'CLIENTE'"
              >
                Cliente
              </button>
              <button
                type="button"
                role="tab"
                [attr.aria-selected]="selectedProfile() === 'ADMIN_SISTEMA'"
                (click)="selectProfile('ADMIN_SISTEMA')"
                data-testid="login-profile-admin"
                class="min-h-[44px] rounded-[9px] text-sm font-semibold transition-all"
                [class.bg-white]="selectedProfile() === 'ADMIN_SISTEMA'"
                [class.text-emerald]="selectedProfile() === 'ADMIN_SISTEMA'"
                [class.shadow-sm]="selectedProfile() === 'ADMIN_SISTEMA'"
                [class.text-slate]="selectedProfile() !== 'ADMIN_SISTEMA'"
              >
                Admin.
              </button>
            </div>
            <p class="text-xs text-muted mt-1.5">Elige el perfil con el que te registraron.</p>
          </div>

          <!-- Identifier Input -->
          <div>
            <div class="flex items-center justify-between mb-1">
              <label for="login-identifier" class="text-sm font-semibold text-ink">
                Usuario o correo
              </label>
              <app-field-help
                title="Usuario o correo"
                description="El usuario o correo registrado en Credi. No distingue mayúsculas."
                fieldKey="login-identifier"
              />
            </div>
            <input
              id="login-identifier"
              type="text"
              formControlName="identifier"
              autocomplete="username"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
              [placeholder]="identifierPlaceholder()"
              data-testid="login-identifier-input"
              [attr.aria-invalid]="showIdentifierError() ? 'true' : 'false'"
              [attr.aria-describedby]="
                showIdentifierError()
                  ? 'login-identifier-hint login-identifier-error'
                  : 'login-identifier-hint'
              "
              class="credi-input"
              [class.field-invalid]="showIdentifierError()"
            />
            @if (showIdentifierError()) {
              <p
                id="login-identifier-error"
                role="alert"
                class="text-xs text-danger mt-1"
                data-testid="login-identifier-error"
              >
                Ingresa tu usuario o correo registrado.
              </p>
            }
            <p id="login-identifier-hint" class="text-xs text-muted mt-1">
              El mismo correo o usuario que figura en tu ficha.
            </p>
          </div>

          <!-- Password Input -->
          <div>
            <div class="flex items-center justify-between mb-1">
              <label for="login-password" class="text-sm font-semibold text-ink">
                Contraseña
              </label>
              <app-field-help
                title="Contraseña"
                description="Contraseña asignada a tu cuenta o tienda. Se valida de forma cifrada."
                fieldKey="login-password"
              />
            </div>
            <div class="credi-input-group" [class.field-invalid]="showPasswordError()">
              <span class="credi-input-group-addon">
                <app-outline-icon name="padlock" [size]="17"></app-outline-icon>
              </span>
              <input
                id="login-password"
                [type]="showPassword() ? 'text' : 'password'"
                formControlName="password"
                autocomplete="current-password"
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
                placeholder="Ingresa tu contraseña"
                data-testid="login-password-input"
                [attr.aria-invalid]="showPasswordError() ? 'true' : 'false'"
                [attr.aria-describedby]="
                  showPasswordError()
                    ? 'login-password-hint login-password-error'
                    : 'login-password-hint'
                "
                class="credi-input-group-control"
              />
              <button
                type="button"
                (click)="showPassword.set(!showPassword())"
                [attr.aria-pressed]="showPassword()"
                [attr.aria-label]="showPassword() ? 'Ocultar contrasena' : 'Mostrar contrasena'"
                data-testid="login-toggle-password-btn"
                class="credi-input-group-btn"
              >
                <app-outline-icon [name]="showPassword() ? 'hidden' : 'eye'" [size]="18"></app-outline-icon>
              </button>
            </div>
            @if (showPasswordError()) {
              <p
                id="login-password-error"
                role="alert"
                class="text-xs text-danger mt-1"
                data-testid="login-password-error"
              >
                Ingresa tu contraseña.
              </p>
            }
            <p id="login-password-hint" class="text-xs text-muted mt-1">
              Ingresa la contraseña asignada a tu cuenta.
            </p>
          </div>

          <!-- Remember Session + Forgot Password -->
          <div class="flex items-center justify-between gap-2 pt-0.5">
            <label
              for="login-remember"
              class="inline-flex items-center gap-2.5 min-h-[44px] cursor-pointer text-sm text-ink select-none"
            >
              <input
                id="login-remember"
                type="checkbox"
                formControlName="rememberMe"
                data-testid="login-remember-checkbox"
                class="w-4 h-4 rounded border-gray-300 text-emerald focus:ring-emerald"
              />
              <span>Recordar sesión</span>
            </label>

            <button
              type="button"
              (click)="openRecoverModal()"
              data-testid="login-forgot-password-btn"
              class="min-h-[44px] px-2 text-sm font-semibold text-emerald hover:text-emerald-hover hover:underline"
            >
              ¿Olvidaste tu clave?
            </button>
          </div>

          <button
            type="submit"
            [disabled]="isSubmitting()"
            data-testid="login-submit-btn"
            class="credi-btn-primary w-full min-h-[48px] text-[15px]"
          >
            {{ isSubmitting() ? 'Validando acceso...' : 'Iniciar sesión' }}
          </button>
        </form>

        <!-- Legal & Financial Rigor Callout Box -->
        <div
          data-testid="login-rigor-callout"
          class="mt-6 rounded-[12px] bg-emerald-soft border border-emerald-ring p-4 space-y-2 text-xs leading-relaxed text-ink"
        >
          <p>
            <span class="font-bold text-emerald">Rigor financiero:</span>
            tasas con 7 decimales y año comercial de 360 días.
          </p>
          <p>
            <span class="font-bold text-emerald">Prelación legal:</span>
            cada pago se aplica a mora, interés y capital.
          </p>
        </div>

        <p class="mt-4 text-center text-xs text-muted">
          Conexión cifrada · Cada acceso queda en auditoría
        </p>

        <!-- Unobtrusive Demo Credentials Helper for Evaluators -->
        <div class="mt-4 pt-3 border-t border-border text-center">
          <button
            type="button"
            (click)="demoPanelOpen.set(!demoPanelOpen())"
            data-testid="login-demo-toggle"
            class="min-h-[44px] px-3 text-xs font-semibold text-slate hover:text-emerald underline-offset-2 hover:underline"
          >
            {{ demoPanelOpen() ? 'Ocultar cuentas de demostración' : 'Cuentas demo para evaluación' }}
          </button>

          @if (demoPanelOpen()) {
            <div
              data-testid="login-demo-panel"
              class="mt-2 text-left space-y-2 rounded-[10px] border border-border bg-paper p-3"
            >
              <p class="text-[11px] text-slate">
                Selecciona una cuenta sembrada para autocompletar credenciales reales y probar su flujo:
              </p>
              @for (demo of demoAccounts; track demo.identifier) {
                <button
                  type="button"
                  (click)="applyDemoAccount(demo)"
                  [attr.data-testid]="'demo-fill-' + demo.identifier"
                  class="w-full text-left rounded-[8px] border border-border bg-white hover:border-emerald px-3 py-2 min-h-[44px] transition-colors"
                >
                  <p class="text-xs font-bold text-ink">{{ demo.label }}</p>
                  <p class="text-[11px] text-muted tabular-nums">{{ demo.identifier }} · {{ demo.note }}</p>
                </button>
              }
            </div>
          }
        </div>
      </div>

      <!-- Public Store Onboarding & Request Tracking Card (below above-the-fold login) -->
      <section
        aria-label="Afiliación y consulta de solicitudes"
        data-testid="login-public-onboarding"
        class="w-full max-w-[440px] credi-card p-5 mt-4 space-y-3"
      >
        <div class="space-y-1">
          <h2 class="text-sm font-extrabold text-ink">¿Quieres afiliar tu bodega o consultar un trámite?</h2>
          <p class="text-xs text-slate leading-relaxed">
            Si eres cliente vecino, obtienes tu línea de crédito directamente en tu bodega presentando tu DNI.
          </p>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <a
            routerLink="/afiliar-tienda"
            data-testid="login-affiliate-store-link"
            class="credi-btn-primary text-xs sm:text-sm min-h-[44px] text-center"
          >
            <app-outline-icon name="home" [size]="16"></app-outline-icon>
            <span>Afiliar mi tienda</span>
          </a>
          <button
            type="button"
            (click)="openTrackRequestDialog()"
            data-testid="login-track-request-btn"
            class="credi-btn-secondary text-xs sm:text-sm min-h-[44px]"
          >
            <app-outline-icon name="search" [size]="16"></app-outline-icon>
            <span>Consultar solicitud</span>
          </button>
        </div>
      </section>

      <!-- Password Recovery Native Dialog -->
      <dialog
        #recoverDialog
        [attr.closedby]="'any'"
        aria-labelledby="recover-modal-title"
        data-testid="recover-modal"
        (close)="onRecoverNativeClose()"
        (pointerdown)="onRecoverPointerDown($event)"
        (pointerup)="onRecoverPointerUp($event)"
        class="credi-dialog"
      >
        <div class="p-5 space-y-4 overflow-y-auto">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h2 id="recover-modal-title" class="text-base font-bold text-ink">
                Recuperar acceso
              </h2>
              <p class="text-xs text-slate mt-0.5">
                Registra una solicitud de restablecimiento de clave temporal.
              </p>
            </div>
            <button
              type="button"
              (click)="recoverModalOpen.set(false)"
              aria-label="Cerrar recuperacion"
              data-testid="recover-modal-close"
              class="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[10px] text-slate hover:bg-gray-100"
            >
              <app-outline-icon name="close" [size]="18"></app-outline-icon>
            </button>
          </div>

          @if (recoverSuccess(); as rec) {
            <div
              data-testid="recover-success-banner"
              class="rounded-[10px] border border-emerald-ring bg-emerald-soft p-3.5 space-y-2"
            >
              <div class="flex items-start gap-2.5">
                <app-outline-icon name="done" [size]="18" class="text-emerald shrink-0 mt-0.5"></app-outline-icon>
                <div class="text-xs text-ink space-y-1">
                  <p class="font-bold text-emerald">{{ rec.message }}</p>
                  @if (rec.supportNote) {
                    <p class="text-slate">{{ rec.supportNote }}</p>
                  }
                  @if (rec.trackingCode) {
                    <p>
                      Código de seguimiento:
                      <code
                        data-testid="recover-tracking-code"
                        class="ml-1 px-2 py-0.5 rounded bg-white border border-emerald-ring font-mono font-bold text-ink tabular-nums"
                      >
                        {{ rec.trackingCode }}
                      </code>
                    </p>
                  }
                  @if (rec.supportChannel) {
                    <p class="text-slate" data-testid="recover-support-channel">
                      Canal: <span class="font-medium text-ink">{{ rec.supportChannel }}</span>
                    </p>
                  }
                  @if (rec.slaHours) {
                    <p class="text-slate tabular-nums">
                      Plazo máximo de atención: <strong class="text-ink">{{ rec.slaHours }} h</strong>
                    </p>
                  }
                </div>
              </div>
              @if (rec.trackingCode) {
                <button
                  type="button"
                  (click)="inspectRecoveryStatus(rec.trackingCode)"
                  data-testid="recover-inspect-status-btn"
                  class="credi-btn-secondary text-xs w-full"
                >
                  <app-outline-icon name="search" [size]="15"></app-outline-icon>
                  <span>Consultar estado de solicitud</span>
                </button>
              }
            </div>
          }

          @if (recoverError()) {
            <div
              role="alert"
              data-testid="recover-error-banner"
              class="rounded-[10px] border border-danger-border bg-danger-bg p-3 text-xs text-danger font-medium"
            >
              {{ recoverError() }}
            </div>
          }

          <form [formGroup]="recoverForm" (ngSubmit)="submitRecovery()" class="space-y-3">
            <div>
              <label for="recover-identifier" class="block text-sm font-semibold text-ink mb-1">
                Usuario o correo registrado
              </label>
              <input
                id="recover-identifier"
                type="text"
                data-dialog-autofocus
                formControlName="identifier"
                autocomplete="username"
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
                placeholder="usuario o correo"
                data-testid="recover-identifier-input"
                class="credi-input"
              />
            </div>

            <div class="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                (click)="recoverModalOpen.set(false)"
                data-testid="recover-cancel-btn"
                class="credi-btn-secondary"
              >
                Cerrar
              </button>
              <button
                type="submit"
                [disabled]="recoverSubmitting()"
                data-testid="recover-submit-btn"
                class="credi-btn-primary"
              >
                {{ recoverSubmitting() ? 'Enviando...' : 'Solicitar clave' }}
              </button>
            </div>
          </form>
        </div>
      </dialog>

      <app-help-center-modal
        [isOpen]="helpModalOpen()"
        [initialRole]="selectedProfile()"
        (closed)="helpModalOpen.set(false)"
      />

      <!-- Public Request Tracking Native Dialog (AFI-... or SOL-...) -->
      <dialog
        #trackDialog
        [attr.closedby]="'any'"
        aria-labelledby="track-request-title"
        data-testid="track-request-dialog"
        (close)="onTrackNativeClose()"
        (pointerdown)="onTrackPointerDown($event)"
        (pointerup)="onTrackPointerUp($event)"
        class="credi-dialog"
      >
        <div class="p-5 space-y-4 overflow-y-auto">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h2 id="track-request-title" class="text-base font-bold text-ink">
                Consultar estado de solicitud
              </h2>
              <p class="text-xs text-slate mt-0.5">
                Ingresa tu código de afiliación (<span class="font-mono">AFI-...</span>) o de cuenta (<span class="font-mono">SOL-...</span>).
              </p>
            </div>
            <button
              type="button"
              (click)="trackDialogOpen.set(false)"
              aria-label="Cerrar consulta de solicitud"
              data-testid="track-request-close-btn"
              class="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[10px] text-slate hover:bg-gray-100"
            >
              <app-outline-icon name="close" [size]="18"></app-outline-icon>
            </button>
          </div>

          <form [formGroup]="trackForm" (ngSubmit)="submitTrackRequest()" class="space-y-3" novalidate>
            <div>
              <label for="track-request-code" class="block text-sm font-semibold text-ink mb-1">
                Código de seguimiento
              </label>
              <div class="flex flex-col sm:flex-row gap-2">
                <input
                  id="track-request-code"
                  type="text"
                  data-dialog-autofocus
                  formControlName="code"
                  autocomplete="off"
                  autocapitalize="characters"
                  spellcheck="false"
                  placeholder="AFI-2026-0001 o SOL-2026-0001"
                  data-testid="track-request-code-input"
                  class="credi-input font-mono uppercase flex-1"
                />
                <button
                  type="submit"
                  [disabled]="trackLoading()"
                  data-testid="track-request-submit-btn"
                  class="credi-btn-primary shrink-0"
                >
                  {{ trackLoading() ? 'Buscando...' : 'Consultar' }}
                </button>
              </div>
            </div>
          </form>

          @if (trackError()) {
            <div
              role="alert"
              data-testid="track-request-error"
              class="rounded-[10px] border border-danger-border bg-danger-bg p-3 text-xs text-danger font-medium"
            >
              {{ trackError() }}
            </div>
          }

          @if (trackedAffiliation(); as afi) {
            <div
              data-testid="track-request-result"
              class="rounded-[12px] border border-border bg-paper p-4 space-y-2 text-xs"
            >
              <div class="flex items-start justify-between gap-2">
                <div>
                  <p class="font-mono font-bold text-muted tabular-nums">{{ afi.trackingCode }}</p>
                  <p class="text-sm font-extrabold text-ink">{{ afi.commercialName }}</p>
                  <p class="text-slate tabular-nums">RUC {{ afi.ruc }}</p>
                </div>
                <span class="px-2.5 py-1 rounded-[6px] bg-emerald-soft text-emerald font-bold">
                  {{ afi.status }}
                </span>
              </div>
              <p class="text-slate">
                Verificación OTP: <strong class="text-ink">{{ afi.verified ? 'Completada' : 'Pendiente' }}</strong> ·
                Plazo: <strong class="text-ink">{{ afi.slaHours }} h</strong>
              </p>
              <p class="text-muted tabular-nums">Registrada: {{ formatDateTime(afi.createdAt) }}</p>
              @if (afi.resolutionNote) {
                <p class="rounded-[8px] border border-border bg-white p-2.5 text-ink">
                  <strong>Resolución:</strong> {{ afi.resolutionNote }}
                </p>
              }
              @if (afi.status === 'PENDIENTE_VERIFICACION') {
                <a
                  [routerLink]="['/afiliar-tienda']"
                  [queryParams]="{ code: afi.trackingCode }"
                  (click)="trackDialogOpen.set(false)"
                  data-testid="track-complete-otp-btn"
                  class="credi-btn-primary text-xs w-full min-h-[44px]"
                >
                  Completar verificación OTP
                </a>
              }
            </div>
          }

          @if (trackedAccountRequest(); as req) {
            <div
              data-testid="track-request-result"
              class="rounded-[12px] border border-border bg-paper p-4 space-y-2 text-xs"
            >
              <div class="flex items-start justify-between gap-2">
                <div>
                  <p class="font-mono font-bold text-muted tabular-nums">{{ req.trackingCode }}</p>
                  <p class="text-sm font-extrabold text-ink">
                    {{ req.type === 'BAJA_CUENTA' ? 'Solicitud de baja de cuenta' : 'Recuperación de clave' }}
                  </p>
                </div>
                <span class="px-2.5 py-1 rounded-[6px] bg-emerald-soft text-emerald font-bold">
                  {{ req.status }}
                </span>
              </div>
              <p class="text-slate">
                Canal de atención: <span class="font-medium text-ink">{{ req.supportChannel }}</span>
              </p>
              <p class="text-slate tabular-nums">
                Plazo SLA: <strong class="text-ink">{{ req.slaHours }} h</strong> ·
                Registrada: {{ formatDateTime(req.createdAt) }}
              </p>
              @if (req.resolutionNote) {
                <p class="rounded-[8px] border border-border bg-white p-2.5 text-ink">
                  <strong>Nota de atención:</strong> {{ req.resolutionNote }}
                </p>
              }
            </div>
          }
        </div>
      </dialog>
      </main>
    </div>
  `,
})
export class LoginPageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly lifecycleApi = inject(LifecycleApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  /** Currently selected profile tab. */
  public readonly selectedProfile = signal<UserRole>('ADMIN_NEGOCIO');

  /** Toggles plaintext visibility for password field. */
  public readonly showPassword = signal(false);

  /** Tracks whether form submission has been attempted. */
  public readonly submitted = signal(false);

  /** Loading flag during POST /api/auth/login. */
  public readonly isSubmitting = signal(false);

  /** Authentication error message displayed above form. */
  public readonly errorMessage = signal<string | null>(null);

  /** Session expiration banner displayed when redirected after invalid/expired JWT. */
  public readonly sessionExpiredMessage = signal<string | null>(null);

  /** Controls visibility of the Help Center modal. */
  public readonly helpModalOpen = signal(false);

  /** Controls visibility of the evaluator demo credentials drawer. */
  public readonly demoPanelOpen = signal(false);

  /** Controls visibility of the password recovery modal. */
  public readonly recoverModalOpen = signal(false);

  /** Loading flag during POST /api/auth/recover-request. */
  public readonly recoverSubmitting = signal(false);

  /** Server message returned on password recovery request. */
  public readonly recoverSuccess = signal<RecoverPasswordTrackingResponse | null>(null);

  /** Error displayed inside the password recovery modal. */
  public readonly recoverError = signal<string | null>(null);

  /** Controls visibility of the public request status tracking dialog. */
  public readonly trackDialogOpen = signal(false);

  /** Loading flag during public request tracking lookup. */
  public readonly trackLoading = signal(false);

  /** Error message shown in the request tracking dialog. */
  public readonly trackError = signal<string | null>(null);

  /** Tracked store affiliation result for AFI-... codes. */
  public readonly trackedAffiliation = signal<StoreAffiliationStatusResponse | null>(null);

  /** Tracked account request result for SOL-... codes. */
  public readonly trackedAccountRequest = signal<PublicAccountRequestStatus | null>(null);

  /** Seeded demo account shortcuts for evaluators. */
  public readonly demoAccounts = DEMO_ACCOUNTS;

  /** Reactive login form enforcing required credentials. */
  public readonly loginForm = this.fb.nonNullable.group({
    identifier: ['', [Validators.required]],
    password: ['', [Validators.required]],
    rememberMe: [false],
  });

  /** Reactive form for password recovery modal. */
  public readonly recoverForm = this.fb.nonNullable.group({
    identifier: ['', [Validators.required]],
  });

  /** Reactive form for public request tracking dialog. */
  public readonly trackForm = this.fb.nonNullable.group({
    code: ['', [Validators.required]],
  });

  private readonly loginFormElRef = viewChild<ElementRef<HTMLFormElement>>('loginFormEl');
  private readonly recoverDialogRef = viewChild<ElementRef<HTMLDialogElement>>('recoverDialog');
  private readonly trackDialogRef = viewChild<ElementRef<HTMLDialogElement>>('trackDialog');
  private recoverStartedOutside = false;
  private trackStartedOutside = false;

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      if (params.get('reason') === 'session_expired') {
        this.sessionExpiredMessage.set(
          'Tu sesión expiró o dejó de ser válida. Inicia sesión nuevamente.',
        );
      } else {
        this.sessionExpiredMessage.set(null);
      }
    });

    effect(() => {
      syncNativeDialogOpen(this.recoverDialogRef()?.nativeElement, this.recoverModalOpen());
    });

    effect(() => {
      syncNativeDialogOpen(this.trackDialogRef()?.nativeElement, this.trackDialogOpen());
    });
  }

  public showIdentifierError(): boolean {
    return shouldShowControlError(this.loginForm.controls.identifier, this.submitted());
  }

  public showPasswordError(): boolean {
    return shouldShowControlError(this.loginForm.controls.password, this.submitted());
  }

  public onRecoverNativeClose(): void {
    if (this.recoverModalOpen()) {
      this.recoverModalOpen.set(false);
    }
  }

  public onRecoverPointerDown(event: PointerEvent): void {
    const dialog = this.recoverDialogRef()?.nativeElement;
    if (dialog) {
      this.recoverStartedOutside = startDialogOutsidePointer(event, dialog);
    }
  }

  public onRecoverPointerUp(event: PointerEvent): void {
    const dialog = this.recoverDialogRef()?.nativeElement;
    if (dialog && finishDialogOutsidePointer(this.recoverStartedOutside, event, dialog)) {
      this.recoverModalOpen.set(false);
    }
    this.recoverStartedOutside = false;
  }

  /**
   * Switches the active login profile tab.
   *
   * @param profile Target UserRole tab.
   */
  public selectProfile(profile: UserRole): void {
    this.selectedProfile.set(profile);
    this.errorMessage.set(null);
  }

  /**
   * Returns a contextual placeholder aligned with the selected profile tab.
   *
   * @returns Placeholder string for the identifier field.
   */
  public identifierPlaceholder(): string {
    switch (this.selectedProfile()) {
      case 'ADMIN_NEGOCIO':
        return 'juan.perez@bodega.pe';
      case 'CLIENTE':
        return 'maria.mendoza';
      case 'ADMIN_SISTEMA':
        return 'admin@credi.pe';
    }
  }

  /**
   * Fills form credentials from a demo preset without bypassing real authentication.
   *
   * @param preset Demo credential preset.
   */
  public applyDemoAccount(preset: DemoAccountPreset): void {
    this.selectedProfile.set(preset.profile);
    this.loginForm.patchValue({
      identifier: preset.identifier,
      password: preset.password,
    });
    this.errorMessage.set(null);
  }

  /**
   * Validates inputs and submits credentials to POST /api/auth/login.
   */
  public submitLogin(): void {
    this.submitted.set(true);
    this.errorMessage.set(null);

    if (this.loginForm.invalid) {
      focusFirstInvalidControl(this.loginFormElRef()?.nativeElement);
      return;
    }

    const { identifier, password, rememberMe } = this.loginForm.getRawValue();
    this.isSubmitting.set(true);

    this.authService
      .login({
        profile: this.authService.toLoginProfileKey(this.selectedProfile()),
        identifier: identifier.trim(),
        password,
        rememberMe,
      })
      .subscribe({
        next: (profile) => {
          this.isSubmitting.set(false);
          this.sessionExpiredMessage.set(null);
          const target = profile.mustChangePassword
            ? '/cambiar-clave'
            : this.authService.getDefaultRouteForRole(profile.role);
          void this.router.navigate([target]);
        },
        error: (err: unknown) => {
          this.isSubmitting.set(false);
          this.errorMessage.set(
            extractErrorMessage(
              err,
              'Credenciales inválidas o perfil incorrecto. Verifica e intenta nuevamente.',
            ),
          );
        },
      });
  }

  /**
   * Opens the password recovery modal pre-filling any typed identifier.
   */
  public openRecoverModal(): void {
    this.recoverSuccess.set(null);
    this.recoverError.set(null);
    const currentIdentifier = this.loginForm.controls.identifier.value.trim();
    this.recoverForm.patchValue({ identifier: currentIdentifier });
    this.recoverModalOpen.set(true);
  }

  /**
   * Sends the password recovery request to POST /api/auth/recover-request.
   */
  public submitRecovery(): void {
    this.recoverError.set(null);
    this.recoverSuccess.set(null);

    if (this.recoverForm.invalid) {
      this.recoverError.set('Ingresa tu usuario o correo para enviar la solicitud.');
      return;
    }

    this.recoverSubmitting.set(true);
    const identifier = this.recoverForm.controls.identifier.value.trim();

    this.authService
      .requestPasswordRecovery({
        identifier,
      })
      .subscribe({
        next: (res) => {
          this.recoverSubmitting.set(false);
          this.recoverSuccess.set(res as RecoverPasswordTrackingResponse);
        },
        error: (err: unknown) => {
          this.recoverSubmitting.set(false);
          this.recoverError.set(
            extractErrorMessage(err, 'No se pudo registrar la solicitud de recuperación.'),
          );
        },
      });
  }

  /**
   * Opens the public request tracking dialog for AFI-... or SOL-... codes.
   *
   * @param prefillCode Optional tracking code to look up immediately.
   */
  public openTrackRequestDialog(prefillCode?: string): void {
    this.trackError.set(null);
    this.trackedAffiliation.set(null);
    this.trackedAccountRequest.set(null);
    this.trackForm.patchValue({ code: prefillCode ?? '' });
    this.trackDialogOpen.set(true);
    if (prefillCode) {
      this.submitTrackRequest();
    }
  }

  /**
   * Closes the recovery dialog and opens the tracking dialog for the generated SOL code.
   *
   * @param trackingCode Generated SOL tracking code.
   */
  public inspectRecoveryStatus(trackingCode: string): void {
    this.recoverModalOpen.set(false);
    this.openTrackRequestDialog(trackingCode);
  }

  /**
   * Looks up either AFI-... or SOL-... tracking codes against the public endpoints.
   */
  public submitTrackRequest(): void {
    this.trackError.set(null);
    this.trackedAffiliation.set(null);
    this.trackedAccountRequest.set(null);

    const code = this.trackForm.controls.code.value.trim().toUpperCase();
    if (!code) {
      this.trackError.set('Ingresa un código de seguimiento (ejemplo: AFI-2026-0001 o SOL-2026-0001).');
      return;
    }

    this.trackLoading.set(true);
    if (code.startsWith('AFI-')) {
      this.lifecycleApi.getPublicAffiliationStatus(code).subscribe({
        next: (res) => {
          this.trackLoading.set(false);
          this.trackedAffiliation.set(res);
        },
        error: (err: unknown) => {
          this.trackLoading.set(false);
          this.trackError.set(
            extractErrorMessage(err, 'No encontramos una solicitud de afiliación con ese código.'),
          );
        },
      });
      return;
    }

    this.lifecycleApi.getPublicAccountRequestStatus(code).subscribe({
      next: (res) => {
        this.trackLoading.set(false);
        this.trackedAccountRequest.set(res);
      },
      error: (err: unknown) => {
        this.trackLoading.set(false);
        this.trackError.set(
          extractErrorMessage(err, 'No encontramos una solicitud con ese código de seguimiento.'),
        );
      },
    });
  }

  public onTrackNativeClose(): void {
    if (this.trackDialogOpen()) {
      this.trackDialogOpen.set(false);
    }
  }

  public onTrackPointerDown(event: PointerEvent): void {
    const dialog = this.trackDialogRef()?.nativeElement;
    if (dialog) {
      this.trackStartedOutside = startDialogOutsidePointer(event, dialog);
    }
  }

  public onTrackPointerUp(event: PointerEvent): void {
    const dialog = this.trackDialogRef()?.nativeElement;
    if (dialog && finishDialogOutsidePointer(this.trackStartedOutside, event, dialog)) {
      this.trackDialogOpen.set(false);
    }
    this.trackStartedOutside = false;
  }

  /**
   * Formats ISO timestamp strings into DD/MM/YYYY HH:mm.
   *
   * @param isoValue ISO datetime string.
   * @returns Formatted date string.
   */
  public formatDateTime(isoValue: string | null | undefined): string {
    return formatDateTimeDDMMYYYY(isoValue);
  }
}
