import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LifecycleApiService } from '../../core/api/lifecycle-api.service';
import {
  CreateStoreAffiliationResponse,
  StoreAffiliationStatus,
  StoreAffiliationStatusResponse,
} from '../../core/models/lifecycle.models';
import { extractErrorMessage, formatDateTimeDDMMYYYY } from '../../core/utils/format.util';
import {
  personNameValidator,
  peruvianPhoneValidator,
  rucValidator,
  trimmedNonBlankValidator,
} from '../../core/validators/credi-validators';
import { OutlineIconComponent } from '../../shared/components/outline-icon/outline-icon.component';
import {
  focusFirstInvalidControl,
  shouldShowControlError,
} from '../../shared/utils/form-validation.util';

const BUSINESS_LINES = [
  'Bodega',
  'Panadería',
  'Pollería',
  'Peluquería',
  'Spa',
  'Carnicería',
  'Frutería',
  'Bazar',
  'Licorería',
  'Otro',
];

/**
 * Public store self-onboarding page (/afiliar-tienda) with prerequisites, accessible sign-up,
 * OTP contact verification, and public AFI tracking lookup.
 */
@Component({
  selector: 'app-store-affiliation-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, OutlineIconComponent],
  template: `
    <div class="min-h-dvh bg-paper text-ink px-4 py-6 sm:py-10">
      <a
        href="#main-content"
        class="visually-hidden inline-flex items-center px-4 py-2 bg-emerald text-white text-sm font-bold rounded-[8px] focus:fixed focus:top-3 focus:left-3 focus:z-50"
      >
        Ir al contenido principal
      </a>

      <main id="main-content" tabindex="-1" class="max-w-4xl mx-auto space-y-6 focus:outline-none">
        <!-- Top Navigation & Brand -->
        <header class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <div class="w-11 h-11 rounded-[12px] bg-emerald text-white font-extrabold text-xl flex items-center justify-center shrink-0">
              C
            </div>
            <div>
              <p class="text-lg font-extrabold text-ink leading-tight">Credi</p>
              <p class="text-xs text-muted">Afiliación pública de bodegas y comercios de barrio</p>
            </div>
          </div>

          <a
            routerLink="/login"
            data-testid="affiliation-back-login-link"
            class="credi-btn-secondary text-sm"
          >
            <app-outline-icon name="back" [size]="17"></app-outline-icon>
            <span>Volver a iniciar sesión</span>
          </a>
        </header>

        <!-- Block 1: Value Proposition & Transparent Prerequisites -->
        <section
          aria-labelledby="affiliation-intro-title"
          data-testid="affiliation-intro-card"
          class="credi-card p-5 sm:p-6 space-y-4"
        >
          <div class="space-y-1.5">
            <p class="text-xs font-bold uppercase tracking-wider text-emerald">
              Para bodegas, panaderías y comercios de barrio
            </p>
            <h1 id="affiliation-intro-title" class="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
              Afilia tu tienda a Credi
            </h1>
            <p class="text-sm text-slate leading-relaxed">
              Digitaliza el cuaderno de fiado con cálculo transparente en soles o dólares,
              reglas del año comercial de 360 días y topes del BCRP, sin comisiones ocultas ni
              gestión compleja de inventario o IGV.
            </p>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div class="rounded-[10px] border border-border bg-paper p-3.5 space-y-1">
              <div class="flex items-center gap-2 text-xs font-bold text-emerald">
                <app-outline-icon name="shield" [size]="16"></app-outline-icon>
                <span>Requisitos de afiliación</span>
              </div>
              <ul class="text-xs text-slate space-y-1 leading-relaxed list-disc pl-4">
                <li>RUC activo (10 o 20, 11 dígitos) y dirección del local.</li>
                <li>DNI vigente del titular (8 dígitos).</li>
                <li>Correo y teléfono verificables para activar acceso.</li>
              </ul>
            </div>

            <div class="rounded-[10px] border border-emerald-ring bg-emerald-soft p-3.5 space-y-1">
              <div class="flex items-center gap-2 text-xs font-bold text-emerald">
                <app-outline-icon name="done" [size]="16"></app-outline-icon>
                <span>Condiciones claras desde el día uno</span>
              </div>
              <ul class="text-xs text-ink space-y-1 leading-relaxed list-disc pl-4">
                <li>0% de comisión por usar la plataforma Credi.</li>
                <li>Sin módulos complejos de stock contable ni facturación IGV.</li>
                <li>Revisión administrativa en máximo 24 horas hábiles.</li>
              </ul>
            </div>
          </div>
        </section>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <!-- Block 2: Sign-up Form & OTP Verification -->
          <section
            aria-labelledby="affiliation-form-title"
            class="lg:col-span-7 credi-card p-5 sm:p-6 space-y-4"
          >
            <div>
              <h2 id="affiliation-form-title" class="text-lg font-extrabold text-ink">
                1. Registra tu comercio
              </h2>
              <p class="text-xs text-slate mt-0.5">
                Los campos marcados con <span aria-hidden="true" class="text-danger font-bold">*</span> son obligatorios.
              </p>
            </div>

            @if (formError()) {
              <div
                role="alert"
                data-testid="affiliation-form-error"
                class="rounded-[10px] border border-danger-border bg-danger-bg p-3.5 flex items-start gap-2.5"
              >
                <app-outline-icon name="warning" [size]="18" class="text-danger shrink-0 mt-0.5"></app-outline-icon>
                <p class="text-xs sm:text-[13px] font-medium text-danger leading-snug">
                  {{ formError() }}
                </p>
              </div>
            }

            @if (!createdAffiliation()) {
              <form
                #affiliationFormEl
                [formGroup]="affiliationForm"
                (ngSubmit)="submitAffiliation()"
                class="space-y-4"
                novalidate
              >
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <!-- RUC -->
                  <div>
                    <label for="aff-ruc" class="block text-sm font-semibold text-ink mb-0.5">
                      RUC <span aria-hidden="true" class="text-danger">*</span>
                    </label>
                    <p id="aff-ruc-hint" class="text-xs text-muted mb-1">11 dígitos numéricos (RUC 10 o 20).</p>
                    <input
                      id="aff-ruc"
                      type="text"
                      inputmode="numeric"
                      maxlength="11"
                      pattern="\\d{11}"
                      required
                      formControlName="ruc"
                      autocomplete="off"
                      spellcheck="false"
                      placeholder="20601234567"
                      data-testid="affiliation-ruc-input"
                      [attr.aria-invalid]="showError('ruc') ? 'true' : 'false'"
                      [attr.aria-describedby]="showError('ruc') ? 'aff-ruc-hint aff-ruc-error' : 'aff-ruc-hint'"
                      class="credi-input tabular-nums"
                      [class.border-danger]="showError('ruc')"
                    />
                    @if (showError('ruc')) {
                      <p id="aff-ruc-error" class="text-xs text-danger mt-1" data-testid="affiliation-ruc-error">
                        Error: ingresa un RUC válido de 11 dígitos numéricos.
                      </p>
                    }
                  </div>

                  <!-- Giro -->
                  <div>
                    <label for="aff-category" class="block text-sm font-semibold text-ink mb-0.5">
                      Rubro o giro <span aria-hidden="true" class="text-danger">*</span>
                    </label>
                    <p id="aff-category-hint" class="text-xs text-muted mb-1">Actividad principal del local.</p>
                    <select
                      id="aff-category"
                      required
                      formControlName="category"
                      data-testid="affiliation-category-select"
                      [attr.aria-invalid]="showError('category') ? 'true' : 'false'"
                      [attr.aria-describedby]="showError('category') ? 'aff-category-hint aff-category-error' : 'aff-category-hint'"
                      class="credi-input"
                    >
                      @for (line of businessLines; track line) {
                        <option [value]="line">{{ line }}</option>
                      }
                    </select>
                    @if (showError('category')) {
                      <p id="aff-category-error" class="text-xs text-danger mt-1">
                        Error: selecciona el rubro de tu tienda.
                      </p>
                    }
                  </div>
                </div>

                <!-- Razón social -->
                <div>
                  <label for="aff-legal-name" class="block text-sm font-semibold text-ink mb-0.5">
                    Razón social <span aria-hidden="true" class="text-danger">*</span>
                  </label>
                  <p id="aff-legal-hint" class="text-xs text-muted mb-1">Tal como figura en SUNAT.</p>
                  <input
                    id="aff-legal-name"
                    type="text"
                    maxlength="180"
                    required
                    formControlName="legalName"
                    autocomplete="organization"
                    placeholder="Inversiones El Sol S.A.C."
                    data-testid="affiliation-legal-name-input"
                    [attr.aria-invalid]="showError('legalName') ? 'true' : 'false'"
                    [attr.aria-describedby]="showError('legalName') ? 'aff-legal-hint aff-legal-error' : 'aff-legal-hint'"
                    class="credi-input"
                    [class.border-danger]="showError('legalName')"
                  />
                  @if (showError('legalName')) {
                    <p id="aff-legal-error" class="text-xs text-danger mt-1" data-testid="affiliation-legal-error">
                      Error: ingresa la razón social de tu comercio.
                    </p>
                  }
                </div>

                <!-- Nombre comercial -->
                <div>
                  <label for="aff-commercial-name" class="block text-sm font-semibold text-ink mb-0.5">
                    Nombre comercial <span aria-hidden="true" class="text-danger">*</span>
                  </label>
                  <p id="aff-commercial-hint" class="text-xs text-muted mb-1">Nombre con el que te conocen tus caseros.</p>
                  <input
                    id="aff-commercial-name"
                    type="text"
                    maxlength="120"
                    required
                    formControlName="commercialName"
                    autocomplete="organization"
                    placeholder="Bodega El Sol"
                    data-testid="affiliation-commercial-name-input"
                    [attr.aria-invalid]="showError('commercialName') ? 'true' : 'false'"
                    [attr.aria-describedby]="showError('commercialName') ? 'aff-commercial-hint aff-commercial-error' : 'aff-commercial-hint'"
                    class="credi-input"
                    [class.border-danger]="showError('commercialName')"
                  />
                  @if (showError('commercialName')) {
                    <p id="aff-commercial-error" class="text-xs text-danger mt-1" data-testid="affiliation-commercial-error">
                      Error: ingresa el nombre comercial de tu tienda.
                    </p>
                  }
                </div>

                <!-- Dirección -->
                <div>
                  <label for="aff-address" class="block text-sm font-semibold text-ink mb-0.5">
                    Dirección del local <span aria-hidden="true" class="text-danger">*</span>
                  </label>
                  <p id="aff-address-hint" class="text-xs text-muted mb-1">Calle, número y distrito.</p>
                  <input
                    id="aff-address"
                    type="text"
                    maxlength="200"
                    required
                    formControlName="address"
                    autocomplete="street-address"
                    placeholder="Av. Los Álamos 245, SJL"
                    data-testid="affiliation-address-input"
                    [attr.aria-invalid]="showError('address') ? 'true' : 'false'"
                    [attr.aria-describedby]="showError('address') ? 'aff-address-hint aff-address-error' : 'aff-address-hint'"
                    class="credi-input"
                    [class.border-danger]="showError('address')"
                  />
                  @if (showError('address')) {
                    <p id="aff-address-error" class="text-xs text-danger mt-1" data-testid="affiliation-address-error">
                      Error: ingresa la dirección de tu tienda.
                    </p>
                  }
                </div>

                <div class="pt-2 border-t border-border grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <!-- Titular -->
                  <div>
                    <label for="aff-owner-name" class="block text-sm font-semibold text-ink mb-0.5">
                      Nombre completo del titular <span aria-hidden="true" class="text-danger">*</span>
                    </label>
                    <input
                      id="aff-owner-name"
                      type="text"
                      maxlength="150"
                      required
                      formControlName="ownerFullName"
                      autocomplete="name"
                      placeholder="Rosa María Quispe Paredes"
                      data-testid="affiliation-owner-name-input"
                      [attr.aria-invalid]="showError('ownerFullName') ? 'true' : 'false'"
                      [attr.aria-describedby]="showError('ownerFullName') ? 'aff-owner-name-error' : null"
                      class="credi-input"
                      [class.border-danger]="showError('ownerFullName')"
                    />
                    @if (showError('ownerFullName')) {
                      <p id="aff-owner-name-error" class="text-xs text-danger mt-1" data-testid="affiliation-owner-name-error">
                        {{
                          affiliationForm.controls.ownerFullName.hasError('required')
                            ? 'Error: ingresa el nombre y apellidos del titular.'
                            : 'Error: usa solo letras, espacios, apóstrofe, punto o guion.'
                        }}
                      </p>
                    }
                  </div>

                  <!-- DNI titular -->
                  <div>
                    <label for="aff-owner-dni" class="block text-sm font-semibold text-ink mb-0.5">
                      DNI del titular <span aria-hidden="true" class="text-danger">*</span>
                    </label>
                    <input
                      id="aff-owner-dni"
                      type="text"
                      inputmode="numeric"
                      maxlength="8"
                      pattern="\\d{8}"
                      required
                      formControlName="ownerDni"
                      autocomplete="off"
                      spellcheck="false"
                      placeholder="41234567"
                      data-testid="affiliation-owner-dni-input"
                      [attr.aria-invalid]="showError('ownerDni') ? 'true' : 'false'"
                      [attr.aria-describedby]="showError('ownerDni') ? 'aff-owner-dni-error' : null"
                      class="credi-input tabular-nums"
                      [class.border-danger]="showError('ownerDni')"
                    />
                    @if (showError('ownerDni')) {
                      <p id="aff-owner-dni-error" class="text-xs text-danger mt-1" data-testid="affiliation-owner-dni-error">
                        Error: ingresa un DNI válido de 8 dígitos numéricos.
                      </p>
                    }
                  </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <!-- Teléfono -->
                  <div>
                    <label for="aff-phone" class="block text-sm font-semibold text-ink mb-0.5">
                      Celular de contacto <span aria-hidden="true" class="text-danger">*</span>
                    </label>
                    <input
                      id="aff-phone"
                      type="tel"
                      maxlength="20"
                      required
                      formControlName="phone"
                      autocomplete="tel"
                      placeholder="+51 987 654 321"
                      data-testid="affiliation-phone-input"
                      [attr.aria-invalid]="showError('phone') ? 'true' : 'false'"
                      [attr.aria-describedby]="showError('phone') ? 'aff-phone-error' : null"
                      class="credi-input tabular-nums"
                      [class.border-danger]="showError('phone')"
                    />
                    @if (showError('phone')) {
                      <p id="aff-phone-error" class="text-xs text-danger mt-1" data-testid="affiliation-phone-error">
                        Error: ingresa un celular peruano válido (ej. 987654321 o +51 987 654 321).
                      </p>
                    }
                  </div>

                  <!-- Correo titular -->
                  <div>
                    <label for="aff-owner-email" class="block text-sm font-semibold text-ink mb-0.5">
                      Correo del administrador <span aria-hidden="true" class="text-danger">*</span>
                    </label>
                    <input
                      id="aff-owner-email"
                      type="email"
                      maxlength="150"
                      required
                      formControlName="ownerEmail"
                      autocomplete="email"
                      spellcheck="false"
                      placeholder="dueno@bodega.pe"
                      data-testid="affiliation-owner-email-input"
                      [attr.aria-invalid]="showError('ownerEmail') ? 'true' : 'false'"
                      [attr.aria-describedby]="showError('ownerEmail') ? 'aff-owner-email-error' : null"
                      class="credi-input"
                      [class.border-danger]="showError('ownerEmail')"
                    />
                    @if (showError('ownerEmail')) {
                      <p id="aff-owner-email-error" class="text-xs text-danger mt-1" data-testid="affiliation-owner-email-error">
                        Error: ingresa un correo electrónico válido (ejemplo@dominio.pe).
                      </p>
                    }
                  </div>
                </div>

                <button
                  type="submit"
                  [attr.aria-busy]="submitting()"
                  data-testid="affiliation-submit-btn"
                  class="credi-btn-primary w-full min-h-[48px]"
                >
                  {{ submitting() ? 'Registrando solicitud...' : 'Enviar solicitud de afiliación' }}
                </button>
              </form>
            } @else {
              <!-- Created Affiliation & Demo OTP Verification Step -->
              @if (createdAffiliation(); as created) {
                <div
                  data-testid="affiliation-created-card"
                  class="rounded-[12px] border border-emerald-ring bg-emerald-soft p-4 space-y-3"
                >
                  <div class="flex items-start gap-2.5">
                    <app-outline-icon name="done" [size]="20" class="text-emerald shrink-0 mt-0.5"></app-outline-icon>
                    <div class="space-y-1 text-xs sm:text-sm text-ink">
                      <p class="font-bold text-emerald">{{ created.message }}</p>
                      <p>
                        Código de seguimiento:
                        <code
                          data-testid="affiliation-tracking-code"
                          class="ml-1 px-2 py-0.5 rounded bg-white border border-emerald-ring font-mono font-bold text-ink tabular-nums"
                        >
                          {{ created.trackingCode }}
                        </code>
                      </p>
                      <p class="text-xs text-slate">
                        Plazo referencial tras verificación: {{ created.slaHours }} horas hábiles.
                      </p>
                    </div>
                  </div>
                </div>

                @if (!verifiedResult()) {
                  <!-- Honest Academic Demo Verification Banner + Single OTP Input -->
                  <div
                    data-testid="affiliation-demo-otp-banner"
                    class="rounded-[12px] border border-grace-border bg-grace-bg p-4 space-y-2"
                  >
                    <div class="flex items-start gap-2.5">
                      <app-outline-icon name="info" [size]="18" class="text-grace-text shrink-0 mt-0.5"></app-outline-icon>
                      <div class="text-xs text-ink space-y-1">
                        <p class="font-bold text-grace-text">
                          Verificación de contacto (entorno académico sin SMTP/SMS externo)
                        </p>
                        <p class="text-slate leading-relaxed">
                          En esta demostración académica no se envían correos ni SMS reales; usa el siguiente código de 6 dígitos para confirmar tu solicitud:
                        </p>
                        <div class="flex flex-wrap items-center gap-2 pt-1">
                          <code
                            data-testid="affiliation-demo-otp-code"
                            class="px-2.5 py-1 rounded bg-white border border-grace-border font-mono text-sm font-extrabold tracking-widest text-ink tabular-nums"
                          >
                            {{ created.demoVerificationCode }}
                          </code>
                          <button
                            type="button"
                            (click)="fillDemoOtp(created.demoVerificationCode)"
                            data-testid="affiliation-fill-demo-otp-btn"
                            class="credi-btn-secondary text-xs min-h-[44px]"
                          >
                            Completar código
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  @if (verifyError()) {
                    <div
                      role="alert"
                      data-testid="affiliation-verify-error"
                      class="rounded-[10px] border border-danger-border bg-danger-bg p-3 text-xs font-medium text-danger"
                    >
                      {{ verifyError() }}
                    </div>
                  }

                  <form
                    #verifyFormEl
                    [formGroup]="verifyForm"
                    (ngSubmit)="submitVerification()"
                    class="space-y-3"
                    novalidate
                  >
                    <div>
                      <label for="aff-otp-input" class="block text-sm font-semibold text-ink mb-0.5">
                        Código de verificación (6 dígitos) <span aria-hidden="true" class="text-danger">*</span>
                      </label>
                      <p id="aff-otp-hint" class="text-xs text-muted mb-1">
                        Ingresa los 6 dígitos para pasar a revisión administrativa.
                      </p>
                      <input
                        id="aff-otp-input"
                        type="text"
                        inputmode="numeric"
                        autocomplete="one-time-code"
                        pattern="\\d{6}"
                        maxlength="6"
                        required
                        formControlName="code"
                        placeholder="000000"
                        data-testid="affiliation-verify-code-input"
                        [attr.aria-invalid]="verifySubmitted() && verifyForm.controls.code.invalid ? 'true' : 'false'"
                        [attr.aria-describedby]="verifySubmitted() && verifyForm.controls.code.invalid ? 'aff-otp-hint aff-otp-error' : 'aff-otp-hint'"
                        class="credi-input font-mono text-lg tracking-[0.35em] tabular-nums"
                      />
                      @if (verifySubmitted() && verifyForm.controls.code.invalid) {
                        <p id="aff-otp-error" class="text-xs text-danger mt-1">
                          Error: ingresa el código numérico de 6 dígitos.
                        </p>
                      }
                    </div>

                    <div class="flex flex-wrap items-center gap-2">
                      <button
                        type="submit"
                        [attr.aria-busy]="verifying()"
                        data-testid="affiliation-verify-btn"
                        class="credi-btn-primary flex-1 min-h-[46px]"
                      >
                        {{ verifying() ? 'Verificando...' : 'Verificar código' }}
                      </button>
                      <button
                        type="button"
                        (click)="startNewAffiliation()"
                        data-testid="affiliation-new-request-btn"
                        class="credi-btn-secondary"
                      >
                        Nueva solicitud
                      </button>
                    </div>
                  </form>
                } @else {
                  <div
                    data-testid="affiliation-verified-banner"
                    class="rounded-[12px] border border-emerald-ring bg-white p-4 space-y-2"
                  >
                    <div class="flex items-center gap-2 text-sm font-bold text-emerald">
                      <app-outline-icon name="checkmark" [size]="18"></app-outline-icon>
                      <span>Contacto verificado. Solicitud en revisión administrativa.</span>
                    </div>
                    <p class="text-xs text-slate leading-relaxed">
                      Tu solicitud <strong class="tabular-nums">{{ verifiedResult()?.trackingCode }}</strong>
                      pasó a estado <strong>{{ statusLabel(verifiedResult()?.status || 'PENDIENTE_REVISION') }}</strong>.
                      Cuando el administrador la apruebe, podrás ingresar con tu correo registrado y clave temporal.
                    </p>
                    <button
                      type="button"
                      (click)="startNewAffiliation()"
                      class="credi-btn-secondary text-xs"
                    >
                      Registrar otra tienda
                    </button>
                  </div>
                }
              }
            }
          </section>

          <!-- Block 3: Public Status Lookup -->
          <section
            aria-labelledby="affiliation-track-title"
            class="lg:col-span-5 credi-card p-5 sm:p-6 space-y-4"
          >
            <div>
              <h2 id="affiliation-track-title" class="text-lg font-extrabold text-ink">
                2. Consultar estado de afiliación
              </h2>
              <p class="text-xs text-slate mt-0.5">
                Ingresa tu código <span class="font-mono font-semibold">AFI-...</span> para ver el avance de tu trámite.
              </p>
            </div>

            <form [formGroup]="trackForm" (ngSubmit)="lookupAffiliation()" class="space-y-3" novalidate>
              <div>
                <label for="aff-track-code" class="block text-sm font-semibold text-ink mb-1">
                  Código de seguimiento
                </label>
                <div class="flex flex-col sm:flex-row gap-2">
                  <input
                    id="aff-track-code"
                    type="text"
                    formControlName="trackingCode"
                    autocomplete="off"
                    autocapitalize="characters"
                    spellcheck="false"
                    placeholder="AFI-2026-1234"
                    data-testid="affiliation-track-input"
                    class="credi-input font-mono uppercase flex-1"
                  />
                  <button
                    type="submit"
                    [attr.aria-busy]="trackingLoading()"
                    data-testid="affiliation-track-btn"
                    class="credi-btn-primary shrink-0"
                  >
                    {{ trackingLoading() ? 'Buscando...' : 'Consultar' }}
                  </button>
                </div>
              </div>
            </form>

            @if (trackError()) {
              <div
                role="alert"
                data-testid="affiliation-track-error"
                class="rounded-[10px] border border-danger-border bg-danger-bg p-3 text-xs font-medium text-danger"
              >
                {{ trackError() }}
              </div>
            }

            @if (trackedAffiliation(); as tracked) {
              <div
                data-testid="affiliation-track-result"
                class="rounded-[12px] border border-border bg-paper p-4 space-y-3"
              >
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <p class="text-xs font-mono font-bold text-muted tabular-nums">
                      {{ tracked.trackingCode }}
                    </p>
                    <h3 class="text-base font-extrabold text-ink truncate">
                      {{ tracked.commercialName }}
                    </h3>
                    <p class="text-xs text-slate tabular-nums">RUC {{ tracked.ruc }}</p>
                  </div>
                  <span
                    data-testid="affiliation-track-status-badge"
                    class="shrink-0 px-2.5 py-1 rounded-[6px] text-xs font-bold"
                    [class.bg-emerald-soft]="tracked.status === 'APROBADA'"
                    [class.text-emerald]="tracked.status === 'APROBADA'"
                    [class.bg-grace-bg]="tracked.status === 'PENDIENTE_VERIFICACION' || tracked.status === 'PENDIENTE_REVISION'"
                    [class.text-grace-text]="tracked.status === 'PENDIENTE_VERIFICACION' || tracked.status === 'PENDIENTE_REVISION'"
                    [class.bg-danger-bg]="tracked.status === 'RECHAZADA'"
                    [class.text-danger]="tracked.status === 'RECHAZADA'"
                  >
                    {{ statusLabel(tracked.status) }}
                  </span>
                </div>

                <!-- Checklist Progress -->
                <ol class="space-y-2 pt-2 border-t border-border text-xs">
                  <li class="flex items-center gap-2 text-ink font-medium">
                    <app-outline-icon name="done" [size]="16" class="text-emerald"></app-outline-icon>
                    <span>Solicitud registrada ({{ formatDateTime(tracked.createdAt) }})</span>
                  </li>
                  <li class="flex items-center gap-2" [class.text-ink]="tracked.verified" [class.font-medium]="tracked.verified" [class.text-muted]="!tracked.verified">
                    <app-outline-icon
                      [name]="tracked.verified ? 'done' : 'clock'"
                      [size]="16"
                      [class.text-emerald]="tracked.verified"
                    ></app-outline-icon>
                    <span>{{ tracked.verified ? 'Contacto verificado con OTP' : 'Pendiente verificación de código OTP' }}</span>
                  </li>
                  <li class="flex items-center gap-2" [class.text-ink]="tracked.status === 'APROBADA' || tracked.status === 'RECHAZADA'" [class.font-medium]="tracked.status === 'APROBADA' || tracked.status === 'RECHAZADA'" [class.text-muted]="tracked.status !== 'APROBADA' && tracked.status !== 'RECHAZADA'">
                    <app-outline-icon
                      [name]="tracked.status === 'APROBADA' ? 'done' : (tracked.status === 'RECHAZADA' ? 'warning' : 'clock')"
                      [size]="16"
                      [class.text-emerald]="tracked.status === 'APROBADA'"
                      [class.text-danger]="tracked.status === 'RECHAZADA'"
                    ></app-outline-icon>
                    <span>
                      @if (tracked.status === 'APROBADA') {
                        Bodega aprobada y activada
                      } @else if (tracked.status === 'RECHAZADA') {
                        Solicitud observada o rechazada
                      } @else {
                        Revisión administrativa (plazo {{ tracked.slaHours }} h)
                      }
                    </span>
                  </li>
                </ol>

                @if (tracked.resolutionNote) {
                  <div class="rounded-[8px] border border-border bg-white p-3 text-xs text-ink">
                    <p class="font-bold text-slate mb-0.5">Nota de resolución:</p>
                    <p>{{ tracked.resolutionNote }}</p>
                  </div>
                }

                @if (tracked.status === 'PENDIENTE_VERIFICACION') {
                  <div
                    data-testid="affiliation-lookup-otp-box"
                    class="rounded-[10px] border border-grace-border bg-white p-3.5 space-y-3"
                  >
                    <p class="text-xs font-bold text-ink">
                      Completa la verificación de contacto con tu código de 6 dígitos
                    </p>

                    @if (lookupDemoOtp(); as demoOtp) {
                      <div
                        role="status"
                        data-testid="affiliation-lookup-demo-otp"
                        class="rounded-[8px] border border-grace-border bg-grace-bg p-2.5 text-xs text-ink flex flex-wrap items-center justify-between gap-2"
                      >
                        <span>
                          Nuevo código (demo):
                          <code class="ml-1 font-mono font-extrabold tracking-widest">{{ demoOtp }}</code>
                        </span>
                        <button
                          type="button"
                          (click)="fillLookupDemoOtp(demoOtp)"
                          data-testid="affiliation-lookup-fill-otp-btn"
                          class="credi-btn-secondary text-xs min-h-[44px]"
                        >
                          Completar código
                        </button>
                      </div>
                    }

                    @if (lookupResendMessage()) {
                      <div
                        role="status"
                        data-testid="affiliation-lookup-resend-success"
                        class="rounded-[8px] border border-emerald-ring bg-emerald-soft p-2.5 text-xs font-medium text-emerald"
                      >
                        {{ lookupResendMessage() }}
                      </div>
                    }

                    @if (lookupVerifyError()) {
                      <div
                        role="alert"
                        data-testid="affiliation-lookup-verify-error"
                        class="rounded-[8px] border border-danger-border bg-danger-bg p-2.5 text-xs font-medium text-danger"
                      >
                        {{ lookupVerifyError() }}
                      </div>
                    }

                    <form [formGroup]="lookupVerifyForm" (ngSubmit)="submitLookupVerification()" class="space-y-2.5" novalidate>
                      <div>
                        <label for="aff-lookup-otp-input" class="block text-xs font-semibold text-ink mb-1">
                          Código OTP (6 dígitos)
                        </label>
                        <input
                          id="aff-lookup-otp-input"
                          type="text"
                          inputmode="numeric"
                          autocomplete="one-time-code"
                          pattern="\\d{6}"
                          maxlength="6"
                          required
                          formControlName="code"
                          placeholder="000000"
                          data-testid="affiliation-lookup-otp-input"
                          [attr.aria-invalid]="
                            lookupVerifySubmitted() && lookupVerifyForm.controls.code.invalid ? 'true' : 'false'
                          "
                          [attr.aria-describedby]="
                            lookupVerifySubmitted() && lookupVerifyForm.controls.code.invalid
                              ? 'aff-lookup-otp-error'
                              : null
                          "
                          class="credi-input font-mono text-lg tracking-[0.3em] tabular-nums"
                        />
                        @if (lookupVerifySubmitted() && lookupVerifyForm.controls.code.invalid) {
                          <p id="aff-lookup-otp-error" role="alert" class="text-xs text-danger mt-1">
                            Ingresa el código numérico de 6 dígitos.
                          </p>
                        }
                      </div>

                      <div class="flex flex-col sm:flex-row gap-2">
                        <button
                          type="submit"
                          [disabled]="lookupVerifying()"
                          data-testid="affiliation-lookup-verify-btn"
                          class="credi-btn-primary text-xs flex-1 min-h-[44px]"
                        >
                          {{ lookupVerifying() ? 'Verificando...' : 'Verificar código' }}
                        </button>
                        <button
                          type="button"
                          [disabled]="lookupResending()"
                          (click)="resendLookupCode()"
                          data-testid="affiliation-lookup-resend-btn"
                          class="credi-btn-secondary text-xs min-h-[44px]"
                        >
                          {{ lookupResending() ? 'Reenviando...' : 'Reenviar código' }}
                        </button>
                      </div>
                    </form>
                  </div>
                }
              </div>
            }
          </section>
        </div>
      </main>
    </div>
  `,
})
export class StoreAffiliationPageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly lifecycleApi = inject(LifecycleApiService);
  private readonly route = inject(ActivatedRoute);

  public readonly businessLines = BUSINESS_LINES;

  public readonly submitted = signal(false);
  public readonly submitting = signal(false);
  public readonly formError = signal<string | null>(null);
  public readonly createdAffiliation = signal<CreateStoreAffiliationResponse | null>(null);

  public readonly verifySubmitted = signal(false);
  public readonly verifying = signal(false);
  public readonly verifyError = signal<string | null>(null);
  public readonly verifiedResult = signal<StoreAffiliationStatusResponse | null>(null);

  public readonly trackingLoading = signal(false);
  public readonly trackError = signal<string | null>(null);
  public readonly trackedAffiliation = signal<StoreAffiliationStatusResponse | null>(null);

  public readonly lookupVerifySubmitted = signal(false);
  public readonly lookupVerifying = signal(false);
  public readonly lookupResending = signal(false);
  public readonly lookupVerifyError = signal<string | null>(null);
  public readonly lookupResendMessage = signal<string | null>(null);
  public readonly lookupDemoOtp = signal<string | null>(null);

  private readonly affiliationFormElRef =
    viewChild<ElementRef<HTMLFormElement>>('affiliationFormEl');

  public readonly affiliationForm = this.fb.nonNullable.group({
    ruc: ['', [Validators.required, rucValidator()]],
    legalName: ['', [Validators.required, trimmedNonBlankValidator(), Validators.maxLength(180)]],
    commercialName: ['', [Validators.required, trimmedNonBlankValidator(), Validators.maxLength(120)]],
    category: ['Bodega', [Validators.required]],
    address: ['', [Validators.required, trimmedNonBlankValidator(), Validators.maxLength(200)]],
    ownerFullName: ['', [Validators.required, personNameValidator(), Validators.maxLength(150)]],
    ownerDni: ['', [Validators.required, Validators.pattern(/^\d{8}$/)]],
    phone: ['', [Validators.required, peruvianPhoneValidator(), Validators.maxLength(20)]],
    ownerEmail: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
  });

  public readonly verifyForm = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
  });

  public readonly trackForm = this.fb.nonNullable.group({
    trackingCode: ['', [Validators.required]],
  });

  public readonly lookupVerifyForm = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
  });

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const codeParam = params.get('code')?.trim().toUpperCase();
      if (codeParam) {
        this.trackForm.patchValue({ trackingCode: codeParam });
        this.fetchTrackingStatus(codeParam);
      }
    });
  }

  /**
   * Checks whether a control in the affiliation form should show inline validation feedback.
   *
   * @param controlName Name of the form control.
   * @returns True if touched or submitted while invalid.
   */
  public showError(controlName: keyof typeof this.affiliationForm.controls): boolean {
    return shouldShowControlError(this.affiliationForm.controls[controlName], this.submitted());
  }

  /**
   * Validates and submits a new store affiliation request to POST /api/public/affiliations.
   */
  public submitAffiliation(): void {
    if (this.submitting()) {
      return;
    }
    this.submitted.set(true);
    this.formError.set(null);

    if (this.affiliationForm.invalid) {
      this.formError.set(
        'Revisa los campos marcados antes de enviar tu solicitud de afiliación.',
      );
      queueMicrotask(() => {
        focusFirstInvalidControl(this.affiliationFormElRef()?.nativeElement);
      });
      return;
    }

    const raw = this.affiliationForm.getRawValue();
    this.submitting.set(true);

    this.lifecycleApi
      .submitStoreAffiliation({
        ruc: raw.ruc.trim(),
        legalName: raw.legalName.trim(),
        commercialName: raw.commercialName.trim(),
        category: raw.category,
        address: raw.address.trim(),
        phone: raw.phone.trim(),
        ownerFullName: raw.ownerFullName.trim(),
        ownerDni: raw.ownerDni.trim(),
        ownerEmail: raw.ownerEmail.trim().toLowerCase(),
      })
      .subscribe({
        next: (res) => {
          this.submitting.set(false);
          this.createdAffiliation.set(res);
          this.verifySubmitted.set(false);
          this.verifyForm.reset({ code: '' });
          this.trackForm.patchValue({ trackingCode: res.trackingCode });
          this.fetchTrackingStatus(res.trackingCode);
        },
        error: (err: unknown) => {
          this.submitting.set(false);
          this.formError.set(
            extractErrorMessage(err, 'No se pudo registrar la solicitud de afiliación.'),
          );
        },
      });
  }

  /**
   * Prefills the academic demo OTP code into the verification input for rapid evaluation.
   *
   * @param demoCode Six-digit code returned by POST /api/public/affiliations.
   */
  public fillDemoOtp(demoCode: string): void {
    this.verifyForm.patchValue({ code: demoCode });
    this.verifyError.set(null);
  }

  /**
   * Verifies the 6-digit OTP code via POST /api/public/affiliations/{code}/verify.
   */
  public submitVerification(): void {
    const created = this.createdAffiliation();
    if (!created || this.verifying()) {
      return;
    }

    this.verifySubmitted.set(true);
    this.verifyError.set(null);

    if (this.verifyForm.invalid) {
      this.verifyError.set('Ingresa el código de verificación de 6 dígitos.');
      return;
    }

    this.verifying.set(true);
    const code = this.verifyForm.controls.code.value.trim();

    this.lifecycleApi.verifyStoreAffiliation(created.trackingCode, { code }).subscribe({
      next: (res) => {
        this.verifying.set(false);
        this.verifiedResult.set(res);
        this.trackedAffiliation.set(res);
      },
      error: (err: unknown) => {
        this.verifying.set(false);
        this.verifyError.set(
          extractErrorMessage(err, 'El código ingresado no es válido. Verifica e intenta nuevamente.'),
        );
      },
    });
  }

  /**
   * Queries GET /api/public/affiliations/{code} for the entered tracking code.
   */
  public lookupAffiliation(): void {
    this.trackError.set(null);
    const code = this.trackForm.controls.trackingCode.value.trim().toUpperCase();
    if (!code) {
      this.trackError.set('Ingresa tu código de seguimiento (ejemplo: AFI-2026-0001).');
      return;
    }
    this.fetchTrackingStatus(code);
  }

  /**
   * Resets the sign-up flow to submit another store affiliation request.
   */
  public startNewAffiliation(): void {
    this.createdAffiliation.set(null);
    this.verifiedResult.set(null);
    this.verifySubmitted.set(false);
    this.verifyError.set(null);
    this.submitted.set(false);
    this.formError.set(null);
    this.affiliationForm.reset({
      ruc: '',
      legalName: '',
      commercialName: '',
      category: 'Bodega',
      address: '',
      ownerFullName: '',
      ownerDni: '',
      phone: '',
      ownerEmail: '',
    });
  }

  /**
   * Translates StoreAffiliationStatus enum codes into user-friendly Spanish badges.
   *
   * @param status StoreAffiliationStatus value.
   * @returns Spanish status label.
   */
  public statusLabel(status: StoreAffiliationStatus): string {
    switch (status) {
      case 'PENDIENTE_VERIFICACION':
        return 'Pendiente verificación';
      case 'PENDIENTE_REVISION':
        return 'En revisión';
      case 'APROBADA':
        return 'Aprobada';
      case 'RECHAZADA':
        return 'Rechazada';
    }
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

  /**
   * Prefills a resent demo OTP code into the lookup verification form.
   *
   * @param demoCode Six-digit code returned by resend-code.
   */
  public fillLookupDemoOtp(demoCode: string): void {
    this.lookupVerifyForm.patchValue({ code: demoCode });
    this.lookupVerifyError.set(null);
  }

  /**
   * Verifies the 6-digit OTP directly from the public tracking lookup card.
   */
  public submitLookupVerification(): void {
    const tracked = this.trackedAffiliation();
    if (!tracked || this.lookupVerifying()) {
      return;
    }

    this.lookupVerifySubmitted.set(true);
    this.lookupVerifyError.set(null);
    this.lookupResendMessage.set(null);

    if (this.lookupVerifyForm.invalid) {
      this.lookupVerifyError.set('Ingresa el código de verificación de 6 dígitos.');
      return;
    }

    this.lookupVerifying.set(true);
    const code = this.lookupVerifyForm.controls.code.value.trim();

    this.lifecycleApi.verifyStoreAffiliation(tracked.trackingCode, { code }).subscribe({
      next: (res) => {
        this.lookupVerifying.set(false);
        this.trackedAffiliation.set(res);
        this.lookupDemoOtp.set(null);
        this.lookupVerifySubmitted.set(false);
        this.lookupVerifyForm.reset({ code: '' });
      },
      error: (err: unknown) => {
        this.lookupVerifying.set(false);
        this.lookupVerifyError.set(
          extractErrorMessage(err, 'El código ingresado no es válido. Verifica e intenta nuevamente.'),
        );
      },
    });
  }

  /**
   * Requests a new 6-digit OTP code via POST /api/public/affiliations/{code}/resend-code.
   */
  public resendLookupCode(): void {
    const tracked = this.trackedAffiliation();
    if (!tracked || this.lookupResending()) {
      return;
    }

    this.lookupResending.set(true);
    this.lookupVerifyError.set(null);
    this.lookupResendMessage.set(null);

    this.lifecycleApi.resendStoreAffiliationCode(tracked.trackingCode).subscribe({
      next: (res) => {
        this.lookupResending.set(false);
        this.trackedAffiliation.set(res);
        this.lookupDemoOtp.set(res.demoVerificationCode ?? null);
        this.lookupResendMessage.set(
          res.message || 'Se generó un nuevo código de verificación de 6 dígitos.',
        );
      },
      error: (err: unknown) => {
        this.lookupResending.set(false);
        this.lookupVerifyError.set(
          extractErrorMessage(err, 'No se pudo reenviar el código de verificación.'),
        );
      },
    });
  }

  private fetchTrackingStatus(code: string): void {
    this.trackingLoading.set(true);
    this.trackError.set(null);
    this.lookupVerifyError.set(null);
    this.lookupResendMessage.set(null);
    this.lookupDemoOtp.set(null);
    this.lookupVerifySubmitted.set(false);

    this.lifecycleApi.getPublicAffiliationStatus(code).subscribe({
      next: (res) => {
        this.trackingLoading.set(false);
        this.trackedAffiliation.set(res);
        if (res.demoVerificationCode) {
          this.lookupDemoOtp.set(res.demoVerificationCode);
        }
      },
      error: (err: unknown) => {
        this.trackingLoading.set(false);
        this.trackedAffiliation.set(null);
        this.trackError.set(
          extractErrorMessage(err, 'No encontramos una solicitud con ese código de seguimiento.'),
        );
      },
    });
  }
}
