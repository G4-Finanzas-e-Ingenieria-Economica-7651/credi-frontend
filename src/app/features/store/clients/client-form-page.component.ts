import { Component, ElementRef, computed, inject, OnInit, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AdminApiService } from '../../../core/api/admin-api.service';
import { StoreClientsApiService } from '../../../core/api/store-clients-api.service';
import { AuthService } from '../../../core/auth/auth.service';
import {
  ActiveRateCapSummary,
  CurrencyCode,
  DocumentType,
  RatePeriod,
  RateType,
} from '../../../core/models/domain.models';
import {
  computePreviewRates,
  extractErrorMessage,
  formatRatePercent,
  toDecimalRate,
  toPercentRate,
} from '../../../core/utils/format.util';
import {
  documentNumberValidator,
  personNameValidator,
  peruvianPhoneValidator,
  usernameValidator,
} from '../../../core/validators/credi-validators';
import { FieldHelpComponent } from '../../../shared/components/field-help/field-help.component';
import { OutlineIconComponent } from '../../../shared/components/outline-icon/outline-icon.component';
import { ShellLayoutComponent } from '../../../shared/components/shell-layout/shell-layout.component';
import { UiStateComponent } from '../../../shared/components/ui-state/ui-state.component';
import {
  focusFirstInvalidControl,
  shouldShowControlError,
} from '../../../shared/utils/form-validation.util';

const DAYS_1_TO_28 = Array.from({ length: 28 }, (_, index) => index + 1);
const DAYS_1_TO_30 = Array.from({ length: 30 }, (_, index) => index + 1);
const INSTALLMENT_RANGE = Array.from({ length: 12 }, (_, index) => index + 1);

/**
 * Screen 3 (4-block registration/edit form): Credit client registration matching Figure 3 and Table 23.
 */
@Component({
  selector: 'app-client-form-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    OutlineIconComponent,
    ShellLayoutComponent,
    FieldHelpComponent,
    UiStateComponent,
  ],
  template: `
    <app-shell-layout
      [pageTitle]="isEditMode() ? 'Editar crédito' : 'Registro crediticio'"
      [contextSubtitle]="'Clientes · ' + storeName()"
    >
      <div class="flex items-center gap-3 mb-5">
        <a
          routerLink="/store/clients"
          aria-label="Volver a lista de clientes"
          data-testid="client-form-back-btn"
          class="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[10px] border border-border bg-white text-ink hover:bg-gray-50"
        >
          <app-outline-icon name="back" [size]="20"></app-outline-icon>
        </a>
        <div>
          <p class="text-xs font-medium text-emerald">Clientes · {{ storeName() }}</p>
          <h1 class="text-2xl font-extrabold text-ink tracking-tight">
            {{ isEditMode() ? 'Editar condiciones crediticias' : 'Registro crediticio' }}
          </h1>
        </div>
      </div>

      @if (loadState() === 'loading') {
        <app-ui-state mode="loading" title="Cargando ficha del cliente..." testIdPrefix="client-form" />
      } @else if (loadState() === 'error') {
        <app-ui-state
          mode="error"
          title="No se pudo cargar la ficha crediticia"
          [message]="loadError()"
          testIdPrefix="client-form"
          (action)="loadClientForEdit()"
        />
      } @else {
        @if (createdCredentials()) {
          <div
            data-testid="client-created-banner"
            class="mb-5 rounded-[12px] border border-emerald-ring bg-emerald-soft p-4 space-y-2"
          >
            <div class="flex items-start gap-2.5">
              <app-outline-icon name="done" [size]="20" class="text-emerald shrink-0 mt-0.5"></app-outline-icon>
              <div class="space-y-1 text-xs sm:text-sm text-ink">
                <p class="font-bold text-emerald">
                  Crédito activado para {{ createdCredentials()?.fullName }} ({{ createdCredentials()?.clientCode }})
                </p>
                <p>
                  Usuario cliente: <span class="font-semibold">{{ createdCredentials()?.username }}</span>
                </p>
                <div class="flex flex-wrap items-center gap-2 pt-1">
                  <span class="font-semibold">Clave temporal:</span>
                  <code
                    data-testid="client-temp-password"
                    class="px-2 py-0.5 rounded bg-white border border-emerald-ring font-mono font-bold tabular-nums"
                  >
                    {{ createdCredentials()?.temporaryPassword }}
                  </code>
                  <button
                    type="button"
                    (click)="copyTempPassword(createdCredentials()?.temporaryPassword || '')"
                    aria-label="Copiar clave temporal del cliente"
                    data-testid="client-copy-password-btn"
                    class="credi-btn-secondary text-xs"
                  >
                    <app-outline-icon [name]="copied() ? 'checkmark' : 'copy'" [size]="15"></app-outline-icon>
                    <span>{{ copied() ? 'Copiado' : 'Copiar' }}</span>
                  </button>
                  <a
                    routerLink="/store/clients"
                    data-testid="client-go-list-btn"
                    class="credi-btn-primary text-xs"
                  >
                    Ver clientes
                  </a>
                </div>
              </div>
            </div>
          </div>
        }

        @if (savedSuccess() && isEditMode()) {
          <div
            data-testid="client-updated-banner"
            class="mb-5 rounded-[12px] border border-emerald-ring bg-emerald-soft p-4 flex items-center justify-between gap-3"
          >
            <div class="flex items-center gap-2 text-xs sm:text-sm font-semibold text-emerald">
              <app-outline-icon name="done" [size]="18"></app-outline-icon>
              <span>Condiciones crediticias actualizadas correctamente.</span>
            </div>
            <a routerLink="/store/clients" class="credi-btn-secondary text-xs">Volver al listado</a>
          </div>
        }

        @if (submitError()) {
          <div
            role="status"
            aria-live="polite"
            data-testid="client-form-error"
            class="mb-5 rounded-[10px] border border-danger-border bg-danger-bg p-3.5 flex items-start gap-2.5"
          >
            <app-outline-icon name="warning" [size]="18" class="text-danger shrink-0 mt-0.5"></app-outline-icon>
            <p class="text-xs sm:text-sm font-medium text-danger">{{ submitError() }}</p>
          </div>
        }

        <form #clientFormEl [formGroup]="form" (ngSubmit)="submitForm()" class="space-y-5" novalidate>
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            <!-- Block 1: Identificación -->
            <section class="credi-card p-5 space-y-4">
              <div class="flex items-center gap-2.5">
                <span class="w-6 h-6 rounded-full bg-emerald-soft text-emerald text-xs font-extrabold inline-flex items-center justify-center">
                  1
                </span>
                <h2 class="text-base font-extrabold text-ink">Identificación</h2>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <div class="min-h-[28px] flex items-center justify-between mb-1">
                    <label for="client-doc-type" class="text-sm font-semibold text-ink">
                      Tipo <span class="text-danger">*</span>
                    </label>
                  </div>
                  <select
                    id="client-doc-type"
                    formControlName="documentType"
                    data-testid="client-doc-type-select"
                    class="credi-input"
                  >
                    <option value="DNI">DNI</option>
                    <option value="CE">CE</option>
                    <option value="OTRO">Otro</option>
                  </select>
                </div>

                <div class="sm:col-span-2">
                  <div class="min-h-[28px] flex items-center justify-between mb-1">
                    <label for="client-doc-number" class="text-sm font-semibold text-ink">
                      DNI / CE <span class="text-danger">*</span>
                    </label>
                    <app-field-help
                      title="DNI / CE"
                      description="DNI de 8 dígitos, CE de 9 a 12 caracteres alfanuméricos u Otro de 6 a 20 caracteres. No puede repetirse en tu tienda."
                      fieldKey="client-dni"
                    />
                  </div>
                  <input
                    id="client-doc-number"
                    type="text"
                    [attr.maxlength]="docNumberMaxLength()"
                    required
                    [attr.inputmode]="form.controls.documentType.value === 'DNI' ? 'numeric' : 'text'"
                    autocomplete="off"
                    formControlName="documentNumber"
                    [placeholder]="docNumberPlaceholder()"
                    data-testid="client-doc-number-input"
                    [attr.aria-invalid]="showError('documentNumber') ? 'true' : 'false'"
                    [attr.aria-describedby]="showError('documentNumber') ? 'client-doc-number-error' : null"
                    class="credi-input tabular-nums"
                    [class.border-danger]="showError('documentNumber')"
                  />
                  @if (showError('documentNumber')) {
                    <p id="client-doc-number-error" class="text-xs text-danger mt-1" data-testid="client-doc-number-error">
                      {{ documentNumberErrorMessage() }}
                    </p>
                  } @else {
                    <p class="text-xs text-muted mt-1">Único en tu tienda.</p>
                  }
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div class="min-h-[28px] flex items-center justify-between mb-1">
                    <label for="client-first-name" class="text-sm font-semibold text-ink">
                      Nombres <span class="text-danger">*</span>
                    </label>
                    <app-field-help
                      title="Nombres y apellidos"
                      description="Como figuran en el documento de identidad."
                      fieldKey="client-nombres"
                    />
                  </div>
                  <input
                    id="client-first-name"
                    type="text"
                    maxlength="100"
                    required
                    [attr.inputmode]="'text'"
                    autocomplete="given-name"
                    formControlName="firstName"
                    placeholder="María Isabel"
                    data-testid="client-first-name-input"
                    [attr.aria-invalid]="showError('firstName') ? 'true' : 'false'"
                    [attr.aria-describedby]="showError('firstName') ? 'client-first-name-error' : null"
                    class="credi-input"
                    [class.border-danger]="showError('firstName')"
                  />
                  @if (showError('firstName')) {
                    <p id="client-first-name-error" class="text-xs text-danger mt-1" data-testid="client-first-name-error">
                      {{ personNameErrorMessage('firstName', 'los nombres') }}
                    </p>
                  } @else {
                    <p class="text-xs text-muted mt-1">Igual que en su documento.</p>
                  }
                </div>

                <div>
                  <div class="min-h-[28px] flex items-center justify-between mb-1">
                    <label for="client-last-name" class="text-sm font-semibold text-ink">
                      Apellidos <span class="text-danger">*</span>
                    </label>
                  </div>
                  <input
                    id="client-last-name"
                    type="text"
                    maxlength="120"
                    required
                    [attr.inputmode]="'text'"
                    autocomplete="family-name"
                    formControlName="lastName"
                    placeholder="Mendoza Flores"
                    data-testid="client-last-name-input"
                    [attr.aria-invalid]="showError('lastName') ? 'true' : 'false'"
                    [attr.aria-describedby]="showError('lastName') ? 'client-last-name-error' : null"
                    class="credi-input"
                    [class.border-danger]="showError('lastName')"
                  />
                  @if (showError('lastName')) {
                    <p id="client-last-name-error" class="text-xs text-danger mt-1" data-testid="client-last-name-error">
                      {{ personNameErrorMessage('lastName', 'los apellidos') }}
                    </p>
                  }
                </div>
              </div>

              <div>
                <div class="min-h-[28px] flex items-center justify-between mb-1">
                  <label for="client-phone" class="text-sm font-semibold text-ink">
                    Celular / WhatsApp <span class="text-danger">*</span>
                  </label>
                  <app-field-help
                    title="Celular / WhatsApp"
                    description="Se usa para enviar la lista de pago y los recordatorios."
                    fieldKey="client-phone"
                  />
                </div>
                <input
                  id="client-phone"
                  type="tel"
                  maxlength="20"
                  required
                  [attr.inputmode]="'tel'"
                  autocomplete="tel"
                  formControlName="phone"
                  placeholder="+51 987 654 321"
                  data-testid="client-phone-input"
                  [attr.aria-invalid]="showError('phone') ? 'true' : 'false'"
                  [attr.aria-describedby]="showError('phone') ? 'client-phone-error' : null"
                  class="credi-input tabular-nums"
                  [class.border-danger]="showError('phone')"
                />
                @if (showError('phone')) {
                  <p id="client-phone-error" class="text-xs text-danger mt-1" data-testid="client-phone-error">
                    {{ phoneErrorMessage() }}
                  </p>
                } @else {
                  <p class="text-xs text-muted mt-1">Recibirá su lista de pago aquí.</p>
                }
              </div>

              <div>
                <div class="flex items-center justify-between mb-1">
                  <label for="client-address" class="text-sm font-semibold text-ink">
                    Dirección
                  </label>
                  <app-field-help
                    title="Dirección"
                    description="Domicilio dentro de la zona de influencia de la tienda."
                    fieldKey="client-address"
                  />
                </div>
                <input
                  id="client-address"
                  type="text"
                  maxlength="250"
                  [attr.inputmode]="'text'"
                  autocomplete="street-address"
                  formControlName="address"
                  placeholder="Av. Los Fresnos 452, dpto. 201"
                  data-testid="client-address-input"
                  class="credi-input"
                />
                <p class="text-xs text-muted mt-1">Opcional.</p>
              </div>

              <div>
                <div class="flex items-center justify-between mb-1">
                  <label for="client-username" class="text-sm font-semibold text-ink">
                    Usuario del cliente <span class="text-danger">*</span>
                  </label>
                  <app-field-help
                    title="Usuario del cliente"
                    description="Con este usuario y una clave temporal el casero consulta su deuda."
                    fieldKey="client-username"
                  />
                </div>
                <input
                  id="client-username"
                  type="text"
                  maxlength="120"
                  required
                  [attr.inputmode]="'text'"
                  autocomplete="username"
                  formControlName="username"
                  placeholder="maria.mendoza"
                  data-testid="client-username-input"
                  [attr.aria-invalid]="showError('username') ? 'true' : 'false'"
                  [attr.aria-describedby]="showError('username') ? 'client-username-error' : null"
                  class="credi-input"
                  [class.border-danger]="showError('username')"
                />
                @if (showError('username')) {
                  <p id="client-username-error" class="text-xs text-danger mt-1" data-testid="client-username-error">
                    {{ usernameErrorMessage() }}
                  </p>
                } @else {
                  <p class="text-xs text-muted mt-1">
                    {{ isEditMode() ? 'Usuario asignado al portal del cliente.' : 'Recibirá una clave temporal.' }}
                  </p>
                }
              </div>
            </section>

            <!-- Block 2: Línea y moneda -->
            <section class="credi-card p-5 space-y-4">
              <div class="flex items-center gap-2.5">
                <span class="w-6 h-6 rounded-full bg-emerald-soft text-emerald text-xs font-extrabold inline-flex items-center justify-center">
                  2
                </span>
                <h2 class="text-base font-extrabold text-ink">Línea y moneda</h2>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div class="min-h-[28px] flex items-center justify-between mb-1">
                    <label for="client-currency" class="text-sm font-semibold text-ink">
                      Moneda <span class="text-danger">*</span>
                    </label>
                    <app-field-help
                      title="Moneda"
                      description="Moneda en la que se registran compras, intereses y pagos de este cliente."
                      fieldKey="client-currency"
                    />
                  </div>
                  <select
                    id="client-currency"
                    formControlName="currency"
                    data-testid="client-currency-select"
                    class="credi-input"
                  >
                    <option value="PEN">Soles (PEN)</option>
                    <option value="USD">Dólares (USD)</option>
                  </select>
                  <p class="text-xs text-muted mt-1">PEN o USD.</p>
                </div>

                <div>
                  <div class="min-h-[28px] flex items-center justify-between mb-1">
                    <label for="client-limit" class="text-sm font-semibold text-ink">
                      Línea <span class="text-danger">*</span>
                    </label>
                    <app-field-help
                      title="Línea de crédito"
                      description="Deuda máxima permitida. Toda compra que la supere se rechaza."
                      fieldKey="client-limit"
                    />
                  </div>
                  <input
                    id="client-limit"
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    formControlName="creditLimit"
                    placeholder="500.00"
                    data-testid="client-limit-input"
                    [attr.aria-invalid]="showError('creditLimit') ? 'true' : 'false'"
                    [attr.aria-describedby]="showError('creditLimit') ? 'client-limit-error' : null"
                    class="credi-input tabular-nums"
                    [class.border-danger]="showError('creditLimit')"
                  />
                  @if (showError('creditLimit')) {
                    <p id="client-limit-error" class="text-xs text-danger mt-1" data-testid="client-limit-error">
                      Error: ingresa una línea de crédito mayor a 0.00.
                    </p>
                  } @else {
                    <p class="text-xs text-muted mt-1">Mayor a 0.00.</p>
                  }
                </div>
              </div>

              <div>
                <div class="flex items-center justify-between mb-1">
                  <label for="client-max-installments" class="text-sm font-semibold text-ink">
                    Plazo máximo <span class="text-danger">*</span>
                  </label>
                  <app-field-help
                    title="Plazo máximo"
                    description="Número máximo de cuotas mensuales que el cliente puede elegir en una compra."
                    fieldKey="client-max-installments"
                  />
                </div>
                <select
                  id="client-max-installments"
                  formControlName="maxInstallments"
                  data-testid="client-max-installments-select"
                  class="credi-input tabular-nums"
                >
                  @for (m of installmentRange; track m) {
                    <option [value]="m">Hasta {{ m }} {{ m === 1 ? 'mes' : 'meses' }}</option>
                  }
                </select>
                <p class="text-xs text-muted mt-1">Límite de cuotas por compra.</p>
              </div>
            </section>

            <!-- Block 3: Tasas pactadas -->
            <section class="credi-card p-5 space-y-4" data-testid="client-rates-section">
              <div class="flex items-center gap-2.5">
                <span class="w-6 h-6 rounded-full bg-emerald-soft text-emerald text-xs font-extrabold inline-flex items-center justify-center">
                  3
                </span>
                <h2 class="text-base font-extrabold text-ink">Tasas pactadas</h2>
              </div>

              <!-- Tasa compensatoria -->
              <div class="space-y-3">
                <p class="text-sm font-bold text-ink">Tasa compensatoria</p>

                <div>
                  <label for="client-comp-type" class="block text-sm font-semibold text-ink mb-1">
                    Tipo de tasa
                  </label>
                  <select
                    id="client-comp-type"
                    formControlName="compRateType"
                    (change)="syncCompCapitalizationState()"
                    data-testid="client-comp-type-select"
                    class="credi-input"
                  >
                    <option value="EFECTIVA">Efectiva</option>
                    <option value="NOMINAL">Nominal</option>
                  </select>
                </div>

                <div class="grid grid-cols-2 gap-1 p-1 rounded-[10px] bg-gray-100 border border-border" role="tablist" aria-label="Tipo de tasa compensatoria">
                  <button
                    type="button"
                    role="tab"
                    [attr.aria-selected]="form.controls.compRateType.value === 'EFECTIVA'"
                    (click)="setCompRateType('EFECTIVA')"
                    data-testid="client-comp-type-efectiva"
                    class="min-h-[44px] rounded-[8px] text-sm font-semibold transition-all"
                    [class.bg-white]="form.controls.compRateType.value === 'EFECTIVA'"
                    [class.text-emerald]="form.controls.compRateType.value === 'EFECTIVA'"
                    [class.shadow-sm]="form.controls.compRateType.value === 'EFECTIVA'"
                    [class.text-slate]="form.controls.compRateType.value !== 'EFECTIVA'"
                  >
                    Efectiva
                  </button>
                  <button
                    type="button"
                    role="tab"
                    [attr.aria-selected]="form.controls.compRateType.value === 'NOMINAL'"
                    (click)="setCompRateType('NOMINAL')"
                    data-testid="client-comp-type-nominal"
                    class="min-h-[44px] rounded-[8px] text-sm font-semibold transition-all"
                    [class.bg-white]="form.controls.compRateType.value === 'NOMINAL'"
                    [class.text-emerald]="form.controls.compRateType.value === 'NOMINAL'"
                    [class.shadow-sm]="form.controls.compRateType.value === 'NOMINAL'"
                    [class.text-slate]="form.controls.compRateType.value !== 'NOMINAL'"
                  >
                    Nominal
                  </button>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div class="min-h-[28px] flex items-center justify-between mb-1">
                      <label for="client-comp-period" class="text-sm font-semibold text-ink">Plazo</label>
                      <app-field-help
                        title="Plazo de la tasa compensatoria"
                        description="Periodo al que está referida la tasa: anual, semestral, mensual o diaria."
                        fieldKey="client-comp-period"
                      />
                    </div>
                    <select
                      id="client-comp-period"
                      formControlName="compRatePeriod"
                      data-testid="client-comp-period-select"
                      class="credi-input"
                    >
                      <option value="ANUAL">Anual</option>
                      <option value="SEMESTRAL">Semestral</option>
                      <option value="TRIMESTRAL">Trimestral</option>
                      <option value="MENSUAL">Mensual</option>
                      <option value="QUINCENAL">Quincenal</option>
                      <option value="DIARIA">Diaria</option>
                    </select>
                    <p class="text-xs text-muted mt-1">Se convierte a TEM con año de 360 días.</p>
                  </div>

                  <div>
                    <div class="min-h-[28px] flex items-center justify-between mb-1">
                      <label for="client-comp-value" class="text-sm font-semibold text-ink">
                        Valor (%) <span class="text-danger">*</span>
                      </label>
                      <app-field-help
                        title="Tasa compensatoria"
                        description="Costo por usar el crédito. Con 18.50% TEA, el sistema obtiene TEM = 1.4245748%. Al guardar se valida que la TEA no supere el tope BCRP vigente."
                        fieldKey="client-comp-value"
                      />
                    </div>
                    <input
                      id="client-comp-value"
                      type="number"
                      step="0.0001"
                      min="0"
                      required
                      formControlName="compRatePercent"
                      placeholder="18.50"
                      data-testid="client-comp-value-input"
                      [attr.aria-invalid]="showError('compRatePercent') ? 'true' : 'false'"
                      [attr.aria-describedby]="showError('compRatePercent') ? 'client-comp-value-error' : null"
                      class="credi-input tabular-nums"
                      [class.border-danger]="showError('compRatePercent')"
                    />
                    @if (showError('compRatePercent')) {
                      <p id="client-comp-value-error" class="text-xs text-danger mt-1" data-testid="client-comp-value-error">
                        Error: ingresa una tasa compensatoria válida (0 o mayor).
                      </p>
                    }
                  </div>
                </div>

                <div>
                  <div class="flex items-center justify-between mb-1">
                    <label for="client-comp-cap" class="text-sm font-semibold text-ink">Capitalización</label>
                    <app-field-help
                      title="Capitalización (compensatoria)"
                      description="Solo para tasas nominales: cada cuánto se suman los intereses al capital. Si no se indica, diaria."
                      fieldKey="client-comp-cap"
                    />
                  </div>
                  <select
                    id="client-comp-cap"
                    formControlName="compCapDays"
                    data-testid="client-comp-cap-select"
                    [attr.aria-invalid]="showError('compCapDays') ? 'true' : 'false'"
                    [attr.aria-describedby]="showError('compCapDays') ? 'client-comp-cap-error' : null"
                    class="credi-input"
                    [class.border-danger]="showError('compCapDays')"
                  >
                    <option [ngValue]="1">Diaria (cada 1 día)</option>
                    <option [ngValue]="15">Quincenal (cada 15 días)</option>
                    <option [ngValue]="30">Mensual (cada 30 días)</option>
                    <option [ngValue]="90">Trimestral (cada 90 días)</option>
                    <option [ngValue]="180">Semestral (cada 180 días)</option>
                    <option [ngValue]="360">Anual (cada 360 días)</option>
                  </select>
                  @if (showError('compCapDays')) {
                    <p id="client-comp-cap-error" class="text-xs text-danger mt-1" data-testid="client-comp-cap-error">
                      Error: selecciona un periodo de capitalización mayor a 0 días para tasa nominal.
                    </p>
                  } @else {
                    <p class="text-xs text-muted mt-1">
                      {{ form.controls.compRateType.value === 'EFECTIVA' ? 'Solo si es nominal · Se activa al elegir Nominal.' : 'Frecuencia de capitalización de la tasa nominal.' }}
                    </p>
                  }
                </div>

                <!-- Live 7-decimal TEM & BCRP Cap Indicator -->
                <div
                  data-testid="client-comp-tem-preview"
                  class="rounded-[10px] border p-3.5 space-y-1.5"
                  [class.border-emerald-ring]="!compExceedsBcrp()"
                  [class.bg-emerald-soft]="!compExceedsBcrp()"
                  [class.border-danger-border]="compExceedsBcrp()"
                  [class.bg-danger-bg]="compExceedsBcrp()"
                >
                  <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span class="font-semibold text-ink">TEM equivalente (360/30):</span>
                    <span class="font-extrabold tabular-nums text-emerald text-sm" data-testid="client-comp-tem-value">
                      {{ compPreview().displayRates.tem }} %
                    </span>
                  </div>
                  <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span class="text-slate">TEA equivalente:</span>
                    <span class="font-bold tabular-nums text-ink" data-testid="client-comp-tea-value">
                      {{ compPreview().displayRates.tea }} %
                    </span>
                  </div>
                  @if (activeRateCaps(); as cap) {
                    <div class="pt-1 flex items-center gap-1.5 text-xs font-semibold"
                         [class.text-emerald]="!compExceedsBcrp()"
                         [class.text-danger]="compExceedsBcrp()">
                      <app-outline-icon
                        [name]="compExceedsBcrp() ? 'warning' : 'done'"
                        [size]="15"
                      ></app-outline-icon>
                      <span class="tabular-nums" data-testid="client-comp-bcrp-status">
                        {{ compExceedsBcrp()
                          ? 'Supera el tope BCRP vigente (' + formatRate(cap.compensatoriaMaxTea, 2) + ')'
                          : 'Dentro del tope BCRP vigente (' + formatRate(cap.compensatoriaMaxTea, 2) + ')' }}
                      </span>
                    </div>
                  }
                </div>
              </div>

              <!-- Tasa moratoria -->
              <div class="pt-3 border-t border-border space-y-3">
                <p class="text-sm font-bold text-ink">Tasa moratoria</p>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div class="min-h-[28px] flex items-center justify-between mb-1">
                      <label for="client-mora-type" class="text-sm font-semibold text-ink">Tipo</label>
                      <app-field-help
                        title="Tipo de tasa moratoria"
                        description="Efectiva o nominal. Se cobra por cada día de atraso sobre el total exigible."
                        fieldKey="client-mora-type"
                      />
                    </div>
                    <select
                      id="client-mora-type"
                      formControlName="moraRateType"
                      (change)="syncMoraCapitalizationState()"
                      data-testid="client-mora-type-select"
                      class="credi-input"
                    >
                      <option value="EFECTIVA">Efectiva</option>
                      <option value="NOMINAL">Nominal</option>
                    </select>
                    <p class="text-xs text-muted mt-1">Por día de atraso.</p>
                  </div>

                  <div>
                    <div class="min-h-[28px] flex items-center justify-between mb-1">
                      <label for="client-mora-period" class="text-sm font-semibold text-ink">Plazo</label>
                      <app-field-help
                        title="Plazo de la tasa moratoria"
                        description="Periodo al que está referida la tasa moratoria."
                        fieldKey="client-mora-period"
                      />
                    </div>
                    <select
                      id="client-mora-period"
                      formControlName="moraRatePeriod"
                      data-testid="client-mora-period-select"
                      class="credi-input"
                    >
                      <option value="ANUAL">Anual</option>
                      <option value="SEMESTRAL">Semestral</option>
                      <option value="TRIMESTRAL">Trimestral</option>
                      <option value="MENSUAL">Mensual</option>
                      <option value="QUINCENAL">Quincenal</option>
                      <option value="DIARIA">Diaria</option>
                    </select>
                    <p class="text-xs text-muted mt-1">Anual por defecto.</p>
                  </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div class="min-h-[28px] flex items-center justify-between mb-1">
                      <label for="client-mora-cap" class="text-sm font-semibold text-ink">Capitalización</label>
                      <app-field-help
                        title="Capitalización (moratoria)"
                        description="Solo si la tasa moratoria es nominal."
                        fieldKey="client-mora-cap"
                      />
                    </div>
                    <select
                      id="client-mora-cap"
                      formControlName="moraCapDays"
                      data-testid="client-mora-cap-select"
                      [attr.aria-invalid]="showError('moraCapDays') ? 'true' : 'false'"
                      [attr.aria-describedby]="showError('moraCapDays') ? 'client-mora-cap-error' : null"
                      class="credi-input"
                      [class.border-danger]="showError('moraCapDays')"
                    >
                      <option [ngValue]="1">Diaria (cada 1 día)</option>
                      <option [ngValue]="15">Quincenal (cada 15 días)</option>
                      <option [ngValue]="30">Mensual (cada 30 días)</option>
                      <option [ngValue]="90">Trimestral (cada 90 días)</option>
                      <option [ngValue]="180">Semestral (cada 180 días)</option>
                      <option [ngValue]="360">Anual (cada 360 días)</option>
                    </select>
                    @if (showError('moraCapDays')) {
                      <p id="client-mora-cap-error" class="text-xs text-danger mt-1" data-testid="client-mora-cap-error">
                        Error: selecciona un periodo de capitalización mayor a 0 días para mora nominal.
                      </p>
                    } @else {
                      <p class="text-xs text-muted mt-1">
                        {{ form.controls.moraRateType.value === 'EFECTIVA' ? 'Solo si es nominal.' : 'Frecuencia de capitalización.' }}
                      </p>
                    }
                  </div>

                  <div>
                    <div class="min-h-[28px] flex items-center justify-between mb-1">
                      <label for="client-mora-value" class="text-sm font-semibold text-ink">
                        Valor (%) <span class="text-danger">*</span>
                      </label>
                      <app-field-help
                        title="Valor de la tasa moratoria"
                        description="Máximo: el tope de tasa moratoria del BCRP (15% de la compensatoria máxima)."
                        fieldKey="client-mora-value"
                      />
                    </div>
                    <input
                      id="client-mora-value"
                      type="number"
                      step="0.0001"
                      min="0"
                      required
                      formControlName="moraRatePercent"
                      placeholder="3.50"
                      data-testid="client-mora-value-input"
                      [attr.aria-invalid]="showError('moraRatePercent') ? 'true' : 'false'"
                      [attr.aria-describedby]="showError('moraRatePercent') ? 'client-mora-value-error' : null"
                      class="credi-input tabular-nums"
                      [class.border-danger]="showError('moraRatePercent')"
                    />
                    @if (showError('moraRatePercent')) {
                      <p id="client-mora-value-error" class="text-xs text-danger mt-1" data-testid="client-mora-value-error">
                        Error: ingresa una tasa moratoria válida (0 o mayor).
                      </p>
                    } @else {
                      <p class="text-xs text-muted mt-1">Máx.: tope moratorio BCRP.</p>
                    }
                  </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate">
                  <p>TEM equivalente: <strong class="tabular-nums text-ink" data-testid="client-mora-tem-value">{{ moraPreview().displayRates.tem }} %</strong></p>
                  <p>TEA equivalente: <strong class="tabular-nums text-ink" data-testid="client-mora-tea-value">{{ moraPreview().displayRates.tea }} %</strong></p>
                </div>
                @if (activeRateCaps(); as moraCap) {
                  <div
                    data-testid="client-mora-bcrp-status"
                    class="rounded-[10px] border px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold"
                    [class.border-emerald-ring]="!moraExceedsBcrp()"
                    [class.bg-emerald-soft]="!moraExceedsBcrp()"
                    [class.text-emerald]="!moraExceedsBcrp()"
                    [class.border-danger-border]="moraExceedsBcrp()"
                    [class.bg-danger-bg]="moraExceedsBcrp()"
                    [class.text-danger]="moraExceedsBcrp()"
                  >
                    <app-outline-icon
                      [name]="moraExceedsBcrp() ? 'warning' : 'done'"
                      [size]="15"
                    ></app-outline-icon>
                    <span class="tabular-nums">
                      {{ moraExceedsBcrp()
                        ? 'Mora supera tope BCRP (' + formatRate(moraCap.moratoriaMaxTea, 2) + ')'
                        : 'Mora dentro del tope BCRP (' + formatRate(moraCap.moratoriaMaxTea, 2) + ')' }}
                    </span>
                  </div>
                }
              </div>
            </section>

            <!-- Block 4: Corte y pago -->
            <section class="credi-card p-5 space-y-4">
              <div class="flex items-center gap-2.5">
                <span class="w-6 h-6 rounded-full bg-emerald-soft text-emerald text-xs font-extrabold inline-flex items-center justify-center">
                  4
                </span>
                <h2 class="text-base font-extrabold text-ink">Corte y pago</h2>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div class="min-h-[28px] flex items-center justify-between mb-1">
                    <label for="client-cutoff-day" class="text-sm font-semibold text-ink">
                      Día de corte <span class="text-danger">*</span>
                    </label>
                    <app-field-help
                      title="Día de corte"
                      description="Día en que se cierran las compras del mes. Las posteriores pasan al ciclo siguiente."
                      fieldKey="client-cutoff-day"
                    />
                  </div>
                  <select
                    id="client-cutoff-day"
                    formControlName="cutoffDay"
                    data-testid="client-cutoff-day-select"
                    class="credi-input tabular-nums"
                  >
                    @for (day of days1To28; track day) {
                      <option [value]="day">{{ padDay(day) }}</option>
                    }
                  </select>
                  <p class="text-xs text-muted mt-1">Entre 1 y 28.</p>
                </div>

                <div>
                  <div class="min-h-[28px] flex items-center justify-between mb-1">
                    <label for="client-cutoff-time" class="text-sm font-semibold text-ink">
                      Hora de corte <span class="text-danger">*</span>
                    </label>
                    <app-field-help
                      title="Hora de corte"
                      description="Hora exacta del cierre en el día de corte."
                      fieldKey="client-cutoff-time"
                    />
                  </div>
                  <input
                    id="client-cutoff-time"
                    type="time"
                    step="1"
                    formControlName="cutoffTime"
                    data-testid="client-cutoff-time-input"
                    class="credi-input tabular-nums"
                  />
                  <p class="text-xs text-muted mt-1">Formato 24 h.</p>
                </div>
              </div>

              <div>
                <div class="flex items-center justify-between mb-1">
                  <label for="client-payment-day" class="text-sm font-semibold text-ink">
                    Día de pago <span class="text-danger">*</span>
                  </label>
                  <app-field-help
                    title="Día de pago"
                    description="Día en que el cliente paga el total de su lista. Si es menor o igual al día de corte, cae en el mes siguiente."
                    fieldKey="client-payment-day"
                  />
                </div>
                <select
                  id="client-payment-day"
                  formControlName="paymentDay"
                  data-testid="client-payment-day-select"
                  class="credi-input tabular-nums"
                >
                  @for (day of days1To30; track day) {
                    <option [value]="day">{{ padDay(day) }}</option>
                  }
                </select>
                <p class="text-xs text-muted mt-1 tabular-nums">{{ paymentRuleHelper() }}</p>
              </div>

              <!-- Ley 27291 Electronic Acceptance -->
              <label
                for="client-law-27291"
                class="flex items-start gap-3 p-3.5 rounded-[10px] border border-border bg-paper cursor-pointer min-h-[44px]"
                [class.border-danger]="showError('acceptsLaw27291')"
              >
                <input
                  id="client-law-27291"
                  type="checkbox"
                  required
                  formControlName="acceptsLaw27291"
                  data-testid="client-law27291-checkbox"
                  [attr.aria-invalid]="showError('acceptsLaw27291') ? 'true' : 'false'"
                  [attr.aria-describedby]="showError('acceptsLaw27291') ? 'client-law27291-error' : null"
                  class="mt-0.5 w-5 h-5 rounded border-gray-300 text-emerald focus:ring-emerald shrink-0"
                />
                <span class="text-xs sm:text-sm text-ink leading-snug">
                  El cliente aceptó electrónicamente las condiciones del crédito (Ley 27291).
                </span>
              </label>

              @if (showError('acceptsLaw27291')) {
                <p id="client-law27291-error" class="text-xs text-danger mt-1 font-medium" data-testid="client-law27291-error">
                  Error: es obligatorio registrar el consentimiento electrónico (Ley 27291).
                </p>
              }

              <div class="space-y-2.5 pt-2">
                <button
                  type="button"
                  (click)="openSimulator()"
                  data-testid="client-simulate-btn"
                  class="credi-btn-secondary w-full min-h-[46px]"
                >
                  Simular plan de pagos
                </button>
                <button
                  type="submit"
                  [disabled]="saving()"
                  data-testid="client-save-btn"
                  class="credi-btn-primary w-full min-h-[48px]"
                >
                  {{ saving() ? 'Guardando condiciones...' : (isEditMode() ? 'Guardar cambios' : 'Guardar y activar crédito') }}
                </button>
              </div>
            </section>
          </div>
        </form>
      }
    </app-shell-layout>
  `,
})
export class ClientFormPageComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly adminApi = inject(AdminApiService);
  private readonly clientsApi = inject(StoreClientsApiService);

  /** Days 1 to 28 selector options for cutoff day. */
  public readonly days1To28 = DAYS_1_TO_28;

  /** Days 1 to 30 selector options for payment day. */
  public readonly days1To30 = DAYS_1_TO_30;

  /** Max installments options (1 to 12 months). */
  public readonly installmentRange = INSTALLMENT_RANGE;

  /** Active route client ID when editing an existing record. */
  public readonly clientId = signal<string | null>(null);

  /** Whether the form operates in update mode rather than create mode. */
  public readonly isEditMode = computed(() => Boolean(this.clientId()));

  /** Page load state for edit mode initialization. */
  public readonly loadState = signal<'loading' | 'ready' | 'error'>('ready');

  /** Load failure error detail. */
  public readonly loadError = signal('');

  /** Active BCRP rate caps for PEN and USD fetched from /api/rate-caps/active. */
  public readonly activeCapsByCurrency = signal<Partial<Record<CurrencyCode, ActiveRateCapSummary>>>({});

  /** Submission guard flag. */
  public readonly submitted = signal(false);

  /** Saving spinner state. */
  public readonly saving = signal(false);

  /** Error banner message. */
  public readonly submitError = signal<string | null>(null);

  /** Update confirmation banner flag. */
  public readonly savedSuccess = signal(false);

  /** Created client portal credentials showing temporary password. */
  public readonly createdCredentials = signal<{
    clientCode: string;
    fullName: string;
    username: string;
    temporaryPassword: string;
  } | null>(null);

  /** Copy feedback flag. */
  public readonly copied = signal(false);

  /** Reactive 4-block credit form. */
  public readonly form = this.fb.nonNullable.group({
    documentType: ['DNI' as DocumentType, [Validators.required]],
    documentNumber: ['', [Validators.required, Validators.maxLength(20), documentNumberValidator('documentType')]],
    firstName: ['', [Validators.required, personNameValidator(), Validators.maxLength(100)]],
    lastName: ['', [Validators.required, personNameValidator(), Validators.maxLength(120)]],
    phone: ['', [Validators.required, peruvianPhoneValidator(), Validators.maxLength(20)]],
    address: ['', [Validators.maxLength(250)]],
    username: ['', [Validators.required, usernameValidator(), Validators.maxLength(120)]],
    currency: ['PEN' as CurrencyCode, [Validators.required]],
    creditLimit: [500, [Validators.required, Validators.min(0.01)]],
    maxInstallments: [3, [Validators.required, Validators.min(1), Validators.max(12)]],
    compRateType: ['EFECTIVA' as RateType, [Validators.required]],
    compRatePeriod: ['ANUAL' as RatePeriod, [Validators.required]],
    compRatePercent: [18.5, [Validators.required, Validators.min(0)]],
    compCapDays: [{ value: 1, disabled: true }, [Validators.required, Validators.min(1)]],
    moraRateType: ['EFECTIVA' as RateType, [Validators.required]],
    moraRatePeriod: ['ANUAL' as RatePeriod, [Validators.required]],
    moraRatePercent: [3.5, [Validators.required, Validators.min(0)]],
    moraCapDays: [{ value: 1, disabled: true }, [Validators.required, Validators.min(1)]],
    cutoffDay: [25, [Validators.required, Validators.min(1), Validators.max(28)]],
    cutoffTime: ['23:59', [Validators.required]],
    paymentDay: [5, [Validators.required, Validators.min(1), Validators.max(30)]],
    acceptsLaw27291: [true, [Validators.requiredTrue]],
  });

  /** Signal mirror updated on any form value change so rate previews stay reactive. */
  private readonly formTick = signal(0);

  private readonly clientFormElRef = viewChild<ElementRef<HTMLFormElement>>('clientFormEl');

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.formTick.update((v) => v + 1);
    });
    this.form.controls.documentType.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.form.controls.documentNumber.updateValueAndValidity();
    });
  }

  /**
   * Loads active BCRP caps and existing client data when editing.
   */
  public ngOnInit(): void {
    this.loadActiveCapsForCurrency('PEN');
    this.loadActiveCapsForCurrency('USD');

    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.clientId.set(id);
      this.loadClientForEdit();
    }
  }

  private loadActiveCapsForCurrency(currency: CurrencyCode): void {
    this.adminApi.getActiveRateCaps(currency).subscribe({
      next: (cap) => {
        this.activeCapsByCurrency.update((prev) => ({ ...prev, [currency]: cap }));
      },
      error: () => {
        /* Rate cap banner degrades cleanly if endpoint is temporarily unreachable. */
      },
    });
  }

  /**
   * Returns authenticated store name.
   *
   * @returns Store commercial name.
   */
  public storeName(): string {
    return this.authService.user()?.storeName || 'Mi tienda';
  }

  /**
   * Fetches client detail from GET /api/store/clients/:id and populates the 4 blocks.
   */
  public loadClientForEdit(): void {
    const id = this.clientId();
    if (!id) {
      return;
    }

    this.loadState.set('loading');
    this.clientsApi.getClient(id).subscribe({
      next: (detail) => {
        const cond = detail.creditCondition;
        this.form.patchValue({
          documentType: detail.documentType,
          documentNumber: detail.documentNumber,
          firstName: detail.firstName,
          lastName: detail.lastName,
          phone: detail.phone,
          address: detail.address ?? '',
          username: detail.username,
          currency: cond.currency,
          creditLimit: cond.creditLimit,
          maxInstallments: cond.maxInstallments,
          compRateType: cond.compRateType,
          compRatePeriod: cond.compRatePeriod,
          compRatePercent: toPercentRate(cond.compRateDecimal),
          compCapDays: cond.compCapDays ?? 1,
          moraRateType: cond.moraRateType,
          moraRatePeriod: cond.moraRatePeriod,
          moraRatePercent: toPercentRate(cond.moraRateDecimal),
          moraCapDays: cond.moraCapDays ?? 1,
          cutoffDay: cond.cutoffDay,
          cutoffTime: cond.cutoffTime,
          paymentDay: cond.paymentDay,
          acceptsLaw27291: cond.acceptsLaw27291,
        });
        this.form.controls.documentType.disable();
        this.form.controls.documentNumber.disable();
        this.form.controls.username.disable();
        this.setCompRateType(cond.compRateType);
        this.syncMoraCapitalizationState();
        this.loadState.set('ready');
      },
      error: (err: unknown) => {
        this.loadError.set(extractErrorMessage(err, 'No se encontró la ficha del cliente.'));
        this.loadState.set('error');
      },
    });
  }

  /**
   * Synchronizes capitalization control enabled state when the compensatory rate type select changes.
   */
  public syncCompCapitalizationState(): void {
    this.setCompRateType(this.form.controls.compRateType.value);
  }

  /**
   * Returns dynamic maxlength attribute matching active documentType backend limits.
   *
   * @returns 8 for DNI, 12 for CE, 20 for OTRO.
   */
  public docNumberMaxLength(): number {
    const docType = this.form.controls.documentType.value;
    if (docType === 'DNI') {
      return 8;
    }
    if (docType === 'CE') {
      return 12;
    }
    return 20;
  }

  /**
   * Returns a representative placeholder matching the selected document type.
   *
   * @returns Placeholder sample text.
   */
  public docNumberPlaceholder(): string {
    const docType = this.form.controls.documentType.value;
    if (docType === 'DNI') {
      return '72819043';
    }
    if (docType === 'CE') {
      return '001234567';
    }
    return 'AB-123456';
  }

  /**
   * Returns explicit Spanish validation feedback for documentNumber based on documentType.
   *
   * @returns Validation error message string.
   */
  public documentNumberErrorMessage(): string {
    const ctrl = this.form.controls.documentNumber;
    if (ctrl.hasError('required')) {
      return 'Error: ingresa el número de documento del cliente.';
    }
    const docType = this.form.controls.documentType.value;
    if (docType === 'DNI') {
      return 'Error: el DNI debe tener exactamente 8 dígitos numéricos.';
    }
    if (docType === 'CE') {
      return 'Error: el Carné de Extranjería debe tener entre 9 y 12 caracteres alfanuméricos.';
    }
    return 'Error: el documento debe tener entre 6 y 20 caracteres (letras, números o guion).';
  }

  /**
   * Returns explicit Spanish validation feedback for person name or surname controls.
   *
   * @param controlName Name of the form control ('firstName' | 'lastName').
   * @param fieldLabel Readable field label for required copy.
   * @returns Validation error message string.
   */
  public personNameErrorMessage(controlName: 'firstName' | 'lastName', fieldLabel: string): string {
    const ctrl = this.form.controls[controlName];
    if (ctrl.hasError('required')) {
      return `Error: ingresa ${fieldLabel} del cliente.`;
    }
    return `Error: ${fieldLabel} solo pueden contener letras, espacios, apóstrofe, punto o guion.`;
  }

  /**
   * Returns explicit Spanish validation feedback for Peruvian mobile phone numbers.
   *
   * @returns Validation error message string.
   */
  public phoneErrorMessage(): string {
    const ctrl = this.form.controls.phone;
    if (ctrl.hasError('required')) {
      return 'Error: ingresa el celular / WhatsApp del cliente.';
    }
    return 'Error: ingresa un celular peruano válido (ej. 987654321 o +51 987 654 321).';
  }

  /**
   * Returns explicit Spanish validation feedback for the client portal username.
   *
   * @returns Validation error message string.
   */
  public usernameErrorMessage(): string {
    const ctrl = this.form.controls.username;
    if (ctrl.hasError('required')) {
      return 'Error: ingresa el usuario del portal para el cliente.';
    }
    return 'Error: el usuario debe tener entre 3 y 120 caracteres válidos (letras, números, ., _, @ o -).';
  }

  /**
   * Switches compensatory rate type between Efectiva and Nominal and toggles capitalization select.
   *
   * @param type Target RateType ('EFECTIVA' or 'NOMINAL').
   */
  public setCompRateType(type: RateType): void {
    this.form.controls.compRateType.setValue(type);
    if (type === 'NOMINAL') {
      this.form.controls.compCapDays.enable();
    } else {
      this.form.controls.compCapDays.disable();
    }
    this.form.controls.compCapDays.updateValueAndValidity();
    this.formTick.update((v) => v + 1);
  }

  /**
   * Enables or disables late-fee capitalization control based on moraRateType.
   */
  public syncMoraCapitalizationState(): void {
    if (this.form.controls.moraRateType.value === 'NOMINAL') {
      this.form.controls.moraCapDays.enable();
    } else {
      this.form.controls.moraCapDays.disable();
    }
    this.form.controls.moraCapDays.updateValueAndValidity();
    this.formTick.update((v) => v + 1);
  }

  /**
   * Live 7-decimal equivalent rates computed under Peruvian 360/30 commercial base.
   *
   * @returns Compensatory TED, TEM, and TEA preview values.
   */
  public readonly compPreview = computed(() => {
    this.formTick();
    const raw = this.form.getRawValue();
    return computePreviewRates(
      raw.compRateType,
      raw.compRatePeriod,
      Number(raw.compRatePercent),
      raw.compRateType === 'NOMINAL' ? Number(raw.compCapDays) : null,
    );
  });

  /**
   * Live equivalent annual rate preview for late-fee interest.
   *
   * @returns Moratory TED, TEM, and TEA preview values.
   */
  public readonly moraPreview = computed(() => {
    this.formTick();
    const raw = this.form.getRawValue();
    return computePreviewRates(
      raw.moraRateType,
      raw.moraRatePeriod,
      Number(raw.moraRatePercent),
      raw.moraRateType === 'NOMINAL' ? Number(raw.moraCapDays) : null,
    );
  });

  /**
   * Active BCRP ceilings for the selected currency.
   *
   * @returns Matching ActiveRateCapSummary or null if unavailable.
   */
  public activeRateCaps(): ActiveRateCapSummary | null {
    this.formTick();
    const currency = this.form.controls.currency.value;
    return this.activeCapsByCurrency()[currency] ?? null;
  }

  /**
   * Indicates whether the compensatory TEA preview exceeds the active BCRP ceiling.
   *
   * @returns True when compensatory TEA is strictly above BCRP cap.
   */
  public compExceedsBcrp(): boolean {
    const cap = this.activeRateCaps();
    if (!cap) {
      return false;
    }
    return this.compPreview().tea > cap.compensatoriaMaxTea + 1e-9;
  }

  /**
   * Indicates whether the moratory TEA preview exceeds the active BCRP ceiling.
   *
   * @returns True when moratory TEA is strictly above BCRP cap.
   */
  public moraExceedsBcrp(): boolean {
    const cap = this.activeRateCaps();
    if (!cap) {
      return false;
    }
    return this.moraPreview().tea > cap.moratoriaMaxTea + 1e-9;
  }

  /**
   * Builds dynamic helper text explaining month rollover and delinquency start day.
   *
   * @returns Spanish explanatory helper string.
   */
  public paymentRuleHelper(): string {
    this.formTick();
    const cutoff = Number(this.form.controls.cutoffDay.value);
    const payment = Number(this.form.controls.paymentDay.value);
    const cycleDesc = payment <= cutoff ? 'Del mes siguiente al corte.' : 'Del mismo mes del corte.';
    if (payment >= 30) {
      return `${cycleDesc} Si vence el 30 (o fin de mes en febrero), desde el día siguiente corre la mora.`;
    }
    const nextDay = this.padDay(payment + 1);
    return `${cycleDesc} Desde el día ${nextDay} corre la mora.`;
  }

  /**
   * Navigates to the French-method simulator preloaded with the current credit parameters.
   */
  public openSimulator(): void {
    const raw = this.form.getRawValue();
    void this.router.navigate(['/store/simulator'], {
      queryParams: {
        clientId: this.clientId() ?? undefined,
        currency: raw.currency,
        creditLimit: raw.creditLimit,
        maxInstallments: raw.maxInstallments,
        cutoffDay: raw.cutoffDay,
        cutoffTime: raw.cutoffTime,
        paymentDay: raw.paymentDay,
        compRateType: raw.compRateType,
        compRatePeriod: raw.compRatePeriod,
        compRateDecimal: toDecimalRate(Number(raw.compRatePercent)),
        compCapDays: raw.compRateType === 'NOMINAL' ? raw.compCapDays : undefined,
      },
    });
  }

  /**
   * Returns whether field-level validation feedback should be displayed for a control.
   *
   * @param controlName Key of the reactive form control.
   * @returns True when invalid after user interaction or submit attempt.
   */
  public showError(controlName: keyof typeof this.form.controls): boolean {
    return shouldShowControlError(this.form.controls[controlName], this.submitted());
  }

  /**
   * Validates credit rules, Ley 27291 consent, and BCRP caps before persisting via REST API.
   */
  public submitForm(): void {
    this.submitted.set(true);
    this.submitError.set(null);
    this.savedSuccess.set(false);
    this.createdCredentials.set(null);

    if (this.form.invalid) {
      this.submitError.set('Revisa los campos obligatorios y confirma el consentimiento Ley 27291.');
      queueMicrotask(() => {
        focusFirstInvalidControl(this.clientFormElRef()?.nativeElement);
      });
      return;
    }
    if (this.compExceedsBcrp() || this.moraExceedsBcrp()) {
      this.submitError.set('Las tasas pactadas no pueden superar el tope vigente del BCRP.');
      return;
    }

    const raw = this.form.getRawValue();
    const creditCondition = {
      currency: raw.currency,
      creditLimit: Number(raw.creditLimit),
      maxInstallments: Number(raw.maxInstallments),
      cutoffDay: Number(raw.cutoffDay),
      cutoffTime: raw.cutoffTime.length === 5 ? `${raw.cutoffTime}:00` : raw.cutoffTime,
      paymentDay: Number(raw.paymentDay),
      compRateType: raw.compRateType,
      compRatePeriod: raw.compRatePeriod,
      compRateDecimal: toDecimalRate(Number(raw.compRatePercent)),
      compCapDays: raw.compRateType === 'NOMINAL' ? Number(raw.compCapDays) : null,
      moraRateType: raw.moraRateType,
      moraRatePeriod: raw.moraRatePeriod,
      moraRateDecimal: toDecimalRate(Number(raw.moraRatePercent)),
      moraCapDays: raw.moraRateType === 'NOMINAL' ? Number(raw.moraCapDays) : null,
      acceptsLaw27291: raw.acceptsLaw27291,
    };

    this.saving.set(true);
    const id = this.clientId();

    if (id) {
      this.clientsApi
        .updateClient(id, {
          firstName: raw.firstName.trim(),
          lastName: raw.lastName.trim(),
          phone: raw.phone.trim(),
          address: raw.address.trim() || null,
          creditCondition,
        })
        .subscribe({
          next: () => {
            this.saving.set(false);
            this.savedSuccess.set(true);
          },
          error: (err: unknown) => {
            this.saving.set(false);
            this.submitError.set(
              extractErrorMessage(err, 'No se pudieron actualizar las condiciones del cliente.'),
            );
          },
        });
      return;
    }

    this.clientsApi
      .createClient({
        documentType: raw.documentType,
        documentNumber: raw.documentNumber.trim(),
        firstName: raw.firstName.trim(),
        lastName: raw.lastName.trim(),
        phone: raw.phone.trim(),
        address: raw.address.trim() || null,
        username: raw.username.trim().toLowerCase(),
        creditCondition,
      })
      .subscribe({
        next: (response) => {
          this.saving.set(false);
          this.createdCredentials.set({
            clientCode: response.client.clientCode,
            fullName: response.client.fullName,
            username: response.client.username,
            temporaryPassword: response.temporaryPassword,
          });
          this.submitted.set(false);
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.submitError.set(
            extractErrorMessage(err, 'No se pudo registrar al cliente ni activar su crédito.'),
          );
        },
      });
  }

  /**
   * Copies the newly issued client temporary password to clipboard.
   *
   * @param value Temporary password string.
   */
  public copyTempPassword(value: string): void {
    if (!value || !navigator.clipboard) {
      return;
    }
    void navigator.clipboard.writeText(value).then(() => {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    });
  }

  /**
   * Formats a decimal interest rate as percentage string.
   *
   * @param decimalRate Decimal fraction rate.
   * @param decimals Precision digits.
   * @returns Formatted rate string.
   */
  public formatRate(decimalRate: number, decimals: number): string {
    return formatRatePercent(decimalRate, decimals);
  }

  /**
   * Pads numeric day value to 2 digits.
   *
   * @param day Day integer 1..29.
   * @returns Padded day string.
   */
  public padDay(day: number): string {
    return String(day).padStart(2, '0');
  }
}
