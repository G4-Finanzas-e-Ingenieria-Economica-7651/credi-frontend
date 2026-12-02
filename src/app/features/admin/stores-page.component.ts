import { Component, ElementRef, effect, inject, OnInit, signal, viewChild } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { AdminApiService } from '../../core/api/admin-api.service';
import { LifecycleApiService } from '../../core/api/lifecycle-api.service';
import { CreateStoreResponse, StoreStatus, StoreSummary } from '../../core/models/domain.models';
import {
  ApproveStoreAffiliationResponse,
  StoreAffiliationStatusResponse,
} from '../../core/models/lifecycle.models';
import {
  extractErrorMessage,
  formatDateDDMMYYYY,
  formatDateTimeDDMMYYYY,
} from '../../core/utils/format.util';
import {
  peruvianPhoneValidator,
  rucValidator,
  trimmedNonBlankValidator,
} from '../../core/validators/credi-validators';
import { FieldHelpComponent } from '../../shared/components/field-help/field-help.component';
import { OutlineIconComponent } from '../../shared/components/outline-icon/outline-icon.component';
import { ShellLayoutComponent } from '../../shared/components/shell-layout/shell-layout.component';
import { UiStateComponent } from '../../shared/components/ui-state/ui-state.component';
import {
  finishDialogOutsidePointer,
  startDialogOutsidePointer,
  syncNativeDialogOpen,
} from '../../shared/utils/dialog.util';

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
 * Screen 2: System Admin affiliate stores management matching Figure 2 and Table 22 contextual help.
 */
@Component({
  selector: 'app-admin-stores-page',
  standalone: true,
  imports: [
    FormsModule,
    ReactiveFormsModule,
    OutlineIconComponent,
    ShellLayoutComponent,
    FieldHelpComponent,
    UiStateComponent,
  ],
  template: `
    <app-shell-layout pageTitle="Tiendas afiliadas" contextSubtitle="Credi · Administrador del sistema">
      <div class="mb-5">
        <p class="text-xs font-medium text-emerald">Credi · Administrador del sistema</p>
        <h1 class="text-2xl font-extrabold text-ink tracking-tight">Tiendas afiliadas</h1>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <!-- Left Master Column: KPI Tabs + Search + Store List -->
        <section class="lg:col-span-7 space-y-4">
          <div class="grid grid-cols-2 gap-3" role="tablist" aria-label="Filtrar tiendas por estado">
            <button
              type="button"
              role="tab"
              [attr.aria-selected]="activeTab() === 'ACTIVA'"
              (click)="switchTab('ACTIVA')"
              data-testid="stores-tab-active"
              class="credi-card p-4 text-left transition-all min-h-[76px]"
              [class.border-emerald]="activeTab() === 'ACTIVA'"
              [class.ring-2]="activeTab() === 'ACTIVA'"
              [class.ring-emerald-soft]="activeTab() === 'ACTIVA'"
            >
              <p class="text-xs font-medium text-slate">Activas</p>
              <p class="text-2xl font-extrabold text-ink tabular-nums mt-0.5" data-testid="stores-active-count">
                {{ activeCount() }}
              </p>
            </button>

            <button
              type="button"
              role="tab"
              [attr.aria-selected]="activeTab() === 'INACTIVA'"
              (click)="switchTab('INACTIVA')"
              data-testid="stores-tab-inactive"
              class="credi-card p-4 text-left transition-all min-h-[76px]"
              [class.border-emerald]="activeTab() === 'INACTIVA'"
              [class.ring-2]="activeTab() === 'INACTIVA'"
              [class.ring-emerald-soft]="activeTab() === 'INACTIVA'"
            >
              <p class="text-xs font-medium text-slate">De baja</p>
              <p class="text-2xl font-extrabold text-ink tabular-nums mt-0.5" data-testid="stores-inactive-count">
                {{ inactiveCount() }}
              </p>
            </button>
          </div>

          <search aria-label="Buscar tiendas">
            <div class="credi-input-group">
              <span class="credi-input-group-addon">
                <app-outline-icon name="search" [size]="18"></app-outline-icon>
              </span>
              <input
                type="search"
                [ngModel]="searchTerm()"
                (ngModelChange)="onSearchChange($event)"
                placeholder="Buscar por RUC o nombre"
                aria-label="Buscar tienda por RUC o nombre"
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
                data-testid="stores-search-input"
                class="credi-input-group-control"
              />
            </div>
          </search>

          @if (actionError()) {
            <div
              role="alert"
              data-testid="stores-action-error"
              class="rounded-[10px] border border-danger-border bg-danger-bg p-3 text-xs font-medium text-danger"
            >
              {{ actionError() }}
            </div>
          }

          @if (listState() === 'loading') {
            <app-ui-state
              mode="loading"
              title="Cargando tiendas afiliadas..."
              testIdPrefix="stores-list"
            />
          } @else if (listState() === 'error') {
            <app-ui-state
              mode="error"
              title="No se pudieron cargar las tiendas"
              [message]="listError()"
              testIdPrefix="stores-list"
              (action)="loadStores()"
            />
          } @else if (stores().length === 0) {
            <app-ui-state
              mode="empty"
              [title]="activeTab() === 'ACTIVA' ? 'Sin tiendas activas en esta vista' : 'Sin tiendas dadas de baja'"
              [message]="searchTerm() ? 'No hubo coincidencias con tu búsqueda actual.' : 'Registra una nueva tienda desde el formulario Alta de tienda.'"
              [actionLabel]="searchTerm() ? 'Limpiar búsqueda' : ''"
              testIdPrefix="stores-list"
              (action)="clearSearch()"
            />
          } @else {
            <div class="space-y-3" data-testid="stores-list">
              @for (store of stores(); track store.id) {
                <article
                  [attr.data-testid]="'store-card-' + store.ruc"
                  class="credi-card p-4 space-y-2.5"
                >
                  <div class="flex items-start justify-between gap-3">
                    <div class="min-w-0">
                      <h2 class="text-base font-bold text-ink truncate">
                        {{ store.commercialName || store.businessName }}
                      </h2>
                      <p class="text-xs text-slate tabular-nums mt-0.5">
                        RUC {{ store.ruc }} · {{ store.businessLine }}
                      </p>
                    </div>
                    <span
                      class="shrink-0 px-2.5 py-1 rounded-[6px] text-xs font-semibold"
                      [class.bg-emerald-soft]="store.status === 'ACTIVA'"
                      [class.text-emerald]="store.status === 'ACTIVA'"
                      [class.bg-gray-100]="store.status === 'INACTIVA'"
                      [class.text-slate]="store.status === 'INACTIVA'"
                    >
                      {{ store.status === 'ACTIVA' ? 'Activa' : 'De baja' }}
                    </span>
                  </div>

                  <p class="text-xs text-muted truncate">
                    {{ store.address }} · Tel. <span class="tabular-nums">{{ store.phone }}</span>
                  </p>

                  <div class="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-border">
                    @if (store.status === 'ACTIVA') {
                      <p class="text-xs text-slate truncate">
                        Admin.: <span class="font-medium text-ink">{{ store.adminEmail || '-' }}</span>
                      </p>
                    } @else {
                      <p class="text-xs text-slate tabular-nums">
                        Baja: {{ formatDate(store.deactivatedAt) }}
                      </p>
                    }

                    @if (store.status === 'ACTIVA') {
                      @if (confirmingDeactivateId() === store.id) {
                        <div class="flex items-center gap-2">
                          <button
                            type="button"
                            (click)="confirmDeactivate(store.id)"
                            [disabled]="updatingStoreId() === store.id"
                            [attr.data-testid]="'store-confirm-deactivate-' + store.ruc"
                            class="min-h-[44px] px-3 rounded-[10px] text-xs font-bold bg-danger text-white hover:opacity-90"
                          >
                            Confirmar baja
                          </button>
                          <button
                            type="button"
                            (click)="confirmingDeactivateId.set(null)"
                            [attr.data-testid]="'store-cancel-deactivate-' + store.ruc"
                            class="credi-btn-secondary text-xs"
                          >
                            Cancelar
                          </button>
                        </div>
                      } @else {
                        <button
                          type="button"
                          (click)="confirmingDeactivateId.set(store.id)"
                          [attr.data-testid]="'store-deactivate-btn-' + store.ruc"
                          class="credi-btn-secondary text-xs"
                        >
                          Dar de baja
                        </button>
                      }
                    } @else {
                      <button
                        type="button"
                        (click)="reactivateStore(store.id)"
                        [disabled]="updatingStoreId() === store.id"
                        [attr.data-testid]="'store-reactivate-btn-' + store.ruc"
                        class="credi-btn-secondary text-xs text-emerald border-emerald/40 hover:bg-emerald-soft"
                      >
                        Reactivar
                      </button>
                    }
                  </div>
                </article>
              }
            </div>
          }
        </section>

        <!-- Right Form Column: Alta de tienda -->
        <section class="lg:col-span-5 credi-card p-5 space-y-4">
          <div>
            <h2 class="text-lg font-extrabold text-ink">Alta de tienda</h2>
            <p class="text-xs text-slate mt-0.5">Datos del comercio y usuario de su administrador.</p>
          </div>

          @if (createdResult()) {
            <div
              data-testid="store-created-banner"
              class="rounded-[10px] border border-emerald-ring bg-emerald-soft p-4 space-y-2"
            >
              <div class="flex items-start gap-2">
                <app-outline-icon name="done" [size]="18" class="text-emerald shrink-0 mt-0.5"></app-outline-icon>
                <div class="text-xs text-ink space-y-1">
                  <p class="font-bold text-emerald">
                    Tienda {{ createdResult()?.store?.commercialName }} dada de alta
                  </p>
                  <p>
                    Usuario admin: <span class="font-semibold">{{ createdResult()?.adminUser?.email }}</span>
                  </p>
                  <div class="flex items-center gap-2 pt-1">
                    <span class="font-semibold">Clave temporal:</span>
                    <code
                      data-testid="store-temp-password"
                      class="px-2 py-0.5 rounded bg-white border border-emerald-ring font-mono font-bold text-ink tabular-nums"
                    >
                      {{ createdResult()?.temporaryPassword }}
                    </code>
                    <button
                      type="button"
                      (click)="copyTempPassword(createdResult()?.temporaryPassword || '')"
                      aria-label="Copiar clave temporal"
                      data-testid="store-copy-password-btn"
                      class="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[8px] text-emerald hover:bg-white"
                    >
                      <app-outline-icon [name]="copiedPassword() ? 'checkmark' : 'copy'" [size]="16"></app-outline-icon>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          }

          @if (formError()) {
            <div
              role="alert"
              data-testid="store-form-error"
              class="rounded-[10px] border border-danger-border bg-danger-bg p-3 text-xs font-medium text-danger"
            >
              {{ formError() }}
            </div>
          }

          <form [formGroup]="storeForm" (ngSubmit)="submitCreateStore()" class="space-y-3.5" novalidate>
            <!-- RUC -->
            <div>
              <div class="flex items-center justify-between mb-1">
                <label for="store-ruc" class="text-sm font-semibold text-ink">
                  RUC <span class="text-danger">*</span>
                </label>
                <app-field-help
                  title="RUC"
                  description="11 dígitos. No puede repetirse en la plataforma."
                  fieldKey="store-ruc"
                />
              </div>
              <input
                id="store-ruc"
                type="text"
                maxlength="11"
                inputmode="numeric"
                formControlName="ruc"
                placeholder="20601234567"
                data-testid="store-ruc-input"
                class="credi-input tabular-nums"
              />
              @if (formSubmitted() && storeForm.controls.ruc.invalid) {
                <p class="text-xs text-danger mt-1">Ingresa un RUC válido de 11 dígitos numéricos.</p>
              } @else {
                <p class="text-xs text-muted mt-1">11 dígitos, único.</p>
              }
            </div>

            <!-- Razón social o nombre comercial -->
            <div>
              <div class="flex items-center justify-between mb-1">
                <label for="store-name" class="text-sm font-semibold text-ink">
                  Razón social o nombre comercial <span class="text-danger">*</span>
                </label>
                <app-field-help
                  title="Razón social o nombre comercial"
                  description="Nombre que verán los clientes en su estado de cuenta."
                  fieldKey="store-name"
                />
              </div>
              <input
                id="store-name"
                type="text"
                maxlength="120"
                formControlName="commercialName"
                placeholder="Bodega Don José"
                data-testid="store-name-input"
                class="credi-input"
              />
              @if (formSubmitted() && storeForm.controls.commercialName.invalid) {
                <p class="text-xs text-danger mt-1">Ingresa el nombre comercial o razón social.</p>
              } @else {
                <p class="text-xs text-muted mt-1">Máx. 120 caracteres.</p>
              }
            </div>

            <!-- Giro -->
            <div>
              <div class="flex items-center justify-between mb-1">
                <label for="store-line" class="text-sm font-semibold text-ink">
                  Giro <span class="text-danger">*</span>
                </label>
                <app-field-help
                  title="Giro"
                  description="Rubro del negocio: bodega, panadería, pollería, peluquería, spa u otro."
                  fieldKey="store-line"
                />
              </div>
              <select
                id="store-line"
                formControlName="businessLine"
                data-testid="store-line-select"
                class="credi-input"
              >
                @for (line of businessLines; track line) {
                  <option [value]="line">{{ line }}</option>
                }
              </select>
              <p class="text-xs text-muted mt-1">Del catálogo de giros.</p>
            </div>

            <!-- Dirección -->
            <div>
              <div class="flex items-center justify-between mb-1">
                <label for="store-address" class="text-sm font-semibold text-ink">
                  Dirección <span class="text-danger">*</span>
                </label>
                <app-field-help
                  title="Dirección"
                  description="Ubicación del local; define su zona de influencia."
                  fieldKey="store-address"
                />
              </div>
              <input
                id="store-address"
                type="text"
                maxlength="200"
                formControlName="address"
                placeholder="Av. Los Fresnos 410, SJL"
                data-testid="store-address-input"
                class="credi-input"
              />
              @if (formSubmitted() && storeForm.controls.address.invalid) {
                <p class="text-xs text-danger mt-1">Ingresa la dirección del comercio.</p>
              } @else {
                <p class="text-xs text-muted mt-1">Calle, número y distrito.</p>
              }
            </div>

            <!-- Teléfono -->
            <div>
              <div class="flex items-center justify-between mb-1">
                <label for="store-phone" class="text-sm font-semibold text-ink">
                  Teléfono <span class="text-danger">*</span>
                </label>
                <app-field-help
                  title="Teléfono"
                  description="Celular de contacto del administrador del negocio."
                  fieldKey="store-phone"
                />
              </div>
              <input
                id="store-phone"
                type="tel"
                maxlength="20"
                formControlName="phone"
                placeholder="+51 9XX XXX XXX"
                data-testid="store-phone-input"
                class="credi-input tabular-nums"
              />
              @if (formSubmitted() && storeForm.controls.phone.invalid) {
                <p class="text-xs text-danger mt-1">
                  Ingresa un celular peruano válido (ej. 987654321 o +51 987 654 321).
                </p>
              } @else {
                <p class="text-xs text-muted mt-1">9 dígitos.</p>
              }
            </div>

            <!-- Correo del administrador -->
            <div>
              <div class="flex items-center justify-between mb-1">
                <label for="store-admin-email" class="text-sm font-semibold text-ink">
                  Correo del administrador <span class="text-danger">*</span>
                </label>
                <app-field-help
                  title="Correo del administrador"
                  description="Será el usuario de inicio de sesión del administrador del negocio. Recibirá una clave temporal."
                  fieldKey="store-admin-email"
                />
              </div>
              <input
                id="store-admin-email"
                type="email"
                maxlength="254"
                formControlName="adminEmail"
                placeholder="admin@tienda.pe"
                data-testid="store-admin-email-input"
                class="credi-input"
              />
              @if (formSubmitted() && storeForm.controls.adminEmail.invalid) {
                <p class="text-xs text-danger mt-1">Ingresa un correo electrónico válido.</p>
              } @else {
                <p class="text-xs text-muted mt-1">Recibirá una clave temporal.</p>
              }
            </div>

            <button
              type="submit"
              [disabled]="creatingStore()"
              data-testid="store-submit-btn"
              class="credi-btn-primary w-full min-h-[48px]"
            >
              {{ creatingStore() ? 'Registrando tienda...' : 'Dar de alta' }}
            </button>
          </form>
        </section>
      </div>

      <!-- Public Store Affiliations Review Section -->
      <section
        aria-labelledby="admin-affiliations-title"
        data-testid="admin-affiliations-section"
        class="mt-6 credi-card p-5 space-y-4"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="admin-affiliations-title" class="text-lg font-extrabold text-ink">
              Solicitudes de afiliación
            </h2>
            <p class="text-xs text-slate mt-0.5">
              Revisa las bodegas registradas desde el portal público y aprueba aquellas con contacto verificado.
            </p>
          </div>
          <button
            type="button"
            (click)="loadAffiliations()"
            data-testid="admin-affiliations-refresh-btn"
            class="credi-btn-secondary text-xs"
          >
            <app-outline-icon name="restore" [size]="15"></app-outline-icon>
            <span>Actualizar</span>
          </button>
        </div>

        @if (approvedAffiliation(); as approved) {
          <div
            data-testid="admin-affiliation-approved-banner"
            class="rounded-[10px] border border-emerald-ring bg-emerald-soft p-4 space-y-1.5 text-xs text-ink"
          >
            <p class="font-bold text-emerald">
              Afiliación {{ approved.trackingCode }} aprobada: {{ approved.storeName }}
            </p>
            <p>
              Administrador creado: <span class="font-semibold">{{ approved.adminEmail }}</span>
            </p>
            <p>
              Clave temporal:
              <code
                data-testid="admin-affiliation-temp-password"
                class="ml-1 px-2 py-0.5 rounded bg-white border border-emerald-ring font-mono font-bold text-ink tabular-nums"
              >
                {{ approved.temporaryPassword }}
              </code>
            </p>
          </div>
        }

        @if (affiliationActionError()) {
          <div
            role="alert"
            data-testid="admin-affiliations-action-error"
            class="rounded-[10px] border border-danger-border bg-danger-bg p-3 text-xs font-medium text-danger"
          >
            {{ affiliationActionError() }}
          </div>
        }

        @if (affiliationsState() === 'loading') {
          <app-ui-state mode="loading" title="Cargando solicitudes de afiliación..." testIdPrefix="admin-affiliations" />
        } @else if (affiliationsState() === 'error') {
          <app-ui-state
            mode="error"
            title="No se pudieron cargar las solicitudes de afiliación"
            [message]="affiliationsError()"
            testIdPrefix="admin-affiliations"
            (action)="loadAffiliations()"
          />
        } @else if (affiliations().length === 0) {
          <app-ui-state
            mode="empty"
            title="Sin solicitudes de afiliación registradas"
            message="Las solicitudes públicas enviadas desde /afiliar-tienda aparecerán aquí para su revisión."
            testIdPrefix="admin-affiliations"
          />
        } @else {
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3" data-testid="admin-affiliations-list">
            @for (aff of affiliations(); track aff.trackingCode) {
              <article
                [attr.data-testid]="'admin-affiliation-card-' + aff.trackingCode"
                class="rounded-[12px] border border-border bg-paper p-4 space-y-2.5"
              >
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <p class="text-[11px] font-mono font-bold text-muted tabular-nums">{{ aff.trackingCode }}</p>
                    <h3 class="text-sm font-extrabold text-ink truncate">{{ aff.commercialName }}</h3>
                    <p class="text-xs text-slate tabular-nums">RUC {{ aff.ruc }} · {{ aff.legalName }}</p>
                  </div>
                  <span
                    class="shrink-0 px-2.5 py-1 rounded-[6px] text-[11px] font-bold"
                    [class.bg-emerald-soft]="aff.status === 'APROBADA'"
                    [class.text-emerald]="aff.status === 'APROBADA'"
                    [class.bg-grace-bg]="aff.status === 'PENDIENTE_REVISION' || aff.status === 'PENDIENTE_VERIFICACION'"
                    [class.text-grace-text]="aff.status === 'PENDIENTE_REVISION' || aff.status === 'PENDIENTE_VERIFICACION'"
                    [class.bg-danger-bg]="aff.status === 'RECHAZADA'"
                    [class.text-danger]="aff.status === 'RECHAZADA'"
                  >
                    {{ aff.status }}
                  </span>
                </div>

                <div class="text-xs text-slate space-y-0.5">
                  <p>Titular: <span class="font-medium text-ink">{{ aff.ownerFullName }}</span> ({{ aff.ownerEmail }})</p>
                  <p class="tabular-nums">
                    OTP: <strong>{{ aff.verified ? 'Verificado' : 'Pendiente' }}</strong> ·
                    {{ formatDateTime(aff.createdAt) }}
                  </p>
                  @if (aff.resolutionNote) {
                    <p class="text-ink">Nota: {{ aff.resolutionNote }}</p>
                  }
                </div>

                @if (aff.status === 'PENDIENTE_REVISION' && aff.id) {
                  <div class="pt-2 border-t border-border flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      (click)="openRejectDialog(aff)"
                      [disabled]="processingAffiliationId() === aff.id"
                      [attr.data-testid]="'admin-reject-affiliation-' + aff.trackingCode"
                      class="credi-btn-secondary text-xs text-danger"
                    >
                      Rechazar
                    </button>
                    <button
                      type="button"
                      (click)="approveAffiliation(aff)"
                      [disabled]="processingAffiliationId() === aff.id"
                      [attr.data-testid]="'admin-approve-affiliation-' + aff.trackingCode"
                      class="credi-btn-primary text-xs"
                    >
                      {{ processingAffiliationId() === aff.id ? 'Procesando...' : 'Aprobar' }}
                    </button>
                  </div>
                }
              </article>
            }
          </div>
        }
      </section>

      <!-- Reject Affiliation Native Dialog -->
      <dialog
        #rejectDialog
        [attr.closedby]="'any'"
        aria-labelledby="reject-affiliation-title"
        data-testid="admin-reject-affiliation-dialog"
        (close)="onRejectNativeClose()"
        (pointerdown)="onRejectPointerDown($event)"
        (pointerup)="onRejectPointerUp($event)"
        class="credi-dialog"
      >
        <div class="p-5 space-y-4 overflow-y-auto">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h2 id="reject-affiliation-title" class="text-base font-bold text-ink">
                Rechazar solicitud {{ rejectingAffiliation()?.trackingCode }}
              </h2>
              <p class="text-xs text-slate mt-0.5">
                Indica el motivo para que el comercio pueda consultarlo con su código de seguimiento.
              </p>
            </div>
            <button
              type="button"
              (click)="rejectingAffiliation.set(null)"
              aria-label="Cerrar dialogo de rechazo"
              class="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[10px] text-slate hover:bg-gray-100"
            >
              <app-outline-icon name="close" [size]="18"></app-outline-icon>
            </button>
          </div>

          <form (ngSubmit)="confirmRejectAffiliation()" class="space-y-3">
            <div>
              <label for="reject-affiliation-reason" class="block text-sm font-semibold text-ink mb-1">
                Motivo del rechazo
              </label>
              <input
                id="reject-affiliation-reason"
                name="rejectReason"
                type="text"
                data-dialog-autofocus
                required
                [(ngModel)]="rejectReason"
                placeholder="Ejemplo: RUC no coincide con domicilio declarado"
                data-testid="admin-reject-affiliation-reason-input"
                class="credi-input"
              />
            </div>

            <div class="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                (click)="rejectingAffiliation.set(null)"
                class="credi-btn-secondary"
              >
                Cancelar
              </button>
              <button
                type="submit"
                [disabled]="!rejectReason.trim() || processingAffiliationId() !== null"
                data-testid="admin-reject-affiliation-confirm-btn"
                class="min-h-[44px] px-4 rounded-[10px] text-sm font-bold bg-danger text-white hover:opacity-90 disabled:opacity-50"
              >
                Confirmar rechazo
              </button>
            </div>
          </form>
        </div>
      </dialog>
    </app-shell-layout>
  `,
})
export class AdminStoresPageComponent implements OnInit {
  private readonly adminApi = inject(AdminApiService);
  private readonly lifecycleApi = inject(LifecycleApiService);
  private readonly fb = inject(FormBuilder);

  /** Available store business line options. */
  public readonly businessLines = BUSINESS_LINES;

  /** Current filter tab ('ACTIVA' or 'INACTIVA'). */
  public readonly activeTab = signal<StoreStatus>('ACTIVA');

  /** Current search query text. */
  public readonly searchTerm = signal('');

  /** Loaded list of stores for the active filter. */
  public readonly stores = signal<StoreSummary[]>([]);

  /** Total count of active stores from API. */
  public readonly activeCount = signal(0);

  /** Total count of deactivated stores from API. */
  public readonly inactiveCount = signal(0);

  /** List presentation state. */
  public readonly listState = signal<'loading' | 'ready' | 'error'>('loading');

  /** List loading error detail. */
  public readonly listError = signal('');

  /** Inline error banner for deactivate/reactivate failures. */
  public readonly actionError = signal<string | null>(null);

  /** Store ID awaiting inline confirmation for deactivation. */
  public readonly confirmingDeactivateId = signal<string | null>(null);

  /** Store ID currently submitting status mutation. */
  public readonly updatingStoreId = signal<string | null>(null);

  /** Tracks whether store creation form was submitted. */
  public readonly formSubmitted = signal(false);

  /** Loading flag during POST /api/admin/stores. */
  public readonly creatingStore = signal(false);

  /** Creation form error banner text. */
  public readonly formError = signal<string | null>(null);

  /** Response from the latest created store showing temporary password. */
  public readonly createdResult = signal<CreateStoreResponse | null>(null);

  /** Copy feedback state for temporary password button. */
  public readonly copiedPassword = signal(false);

  /** Public store affiliation requests list for System Admin review. */
  public readonly affiliations = signal<StoreAffiliationStatusResponse[]>([]);
  public readonly affiliationsState = signal<'loading' | 'ready' | 'error'>('loading');
  public readonly affiliationsError = signal('');
  public readonly affiliationActionError = signal<string | null>(null);
  public readonly processingAffiliationId = signal<string | null>(null);
  public readonly approvedAffiliation = signal<ApproveStoreAffiliationResponse | null>(null);
  public readonly rejectingAffiliation = signal<StoreAffiliationStatusResponse | null>(null);
  public rejectReason = '';

  private readonly rejectDialogRef = viewChild<ElementRef<HTMLDialogElement>>('rejectDialog');
  private rejectStartedOutside = false;

  /** Reactive store registration form. */
  public readonly storeForm = this.fb.nonNullable.group({
    ruc: ['', [Validators.required, rucValidator()]],
    commercialName: ['', [Validators.required, trimmedNonBlankValidator(), Validators.maxLength(120)]],
    businessLine: ['Bodega', [Validators.required]],
    address: ['', [Validators.required, trimmedNonBlankValidator(), Validators.maxLength(200)]],
    phone: ['', [Validators.required, peruvianPhoneValidator(), Validators.maxLength(20)]],
    adminEmail: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
  });

  constructor() {
    effect(() => {
      syncNativeDialogOpen(this.rejectDialogRef()?.nativeElement, Boolean(this.rejectingAffiliation()));
    });
  }

  /**
   * Loads initial active stores list and pending store affiliations upon initialization.
   */
  public ngOnInit(): void {
    this.loadStores();
    this.loadAffiliations();
  }

  /**
   * Fetches stores matching active tab and search query from GET /api/admin/stores.
   */
  public loadStores(): void {
    this.listState.set('loading');
    this.actionError.set(null);

    this.adminApi.listStores(this.activeTab(), this.searchTerm()).subscribe({
      next: (res) => {
        this.stores.set(res.items);
        this.activeCount.set(res.activeCount);
        this.inactiveCount.set(res.inactiveCount);
        this.listState.set('ready');
      },
      error: (err: unknown) => {
        this.listError.set(extractErrorMessage(err, 'Error al consultar tiendas afiliadas.'));
        this.listState.set('error');
      },
    });
  }

  /**
   * Switches between Activas and De baja tabs and reloads records.
   *
   * @param tab Target StoreStatus tab.
   */
  public switchTab(tab: StoreStatus): void {
    this.activeTab.set(tab);
    this.confirmingDeactivateId.set(null);
    this.loadStores();
  }

  /**
   * Updates search query and refreshes the store list.
   *
   * @param value New search string.
   */
  public onSearchChange(value: string): void {
    this.searchTerm.set(value);
    this.loadStores();
  }

  /**
   * Resets search input and reloads all stores in the current tab.
   */
  public clearSearch(): void {
    this.searchTerm.set('');
    this.loadStores();
  }

  /**
   * Confirms deactivation of an active store via PATCH /api/admin/stores/:id/status.
   *
   * @param storeId Target store UUID.
   */
  public confirmDeactivate(storeId: string): void {
    this.updatingStoreId.set(storeId);
    this.actionError.set(null);

    this.adminApi.updateStoreStatus(storeId, 'INACTIVA').subscribe({
      next: () => {
        this.updatingStoreId.set(null);
        this.confirmingDeactivateId.set(null);
        this.loadStores();
      },
      error: (err: unknown) => {
        this.updatingStoreId.set(null);
        this.actionError.set(extractErrorMessage(err, 'No se pudo dar de baja a la tienda.'));
      },
    });
  }

  /**
   * Reactivates an inactive store via PATCH /api/admin/stores/:id/status.
   *
   * @param storeId Target store UUID.
   */
  public reactivateStore(storeId: string): void {
    this.updatingStoreId.set(storeId);
    this.actionError.set(null);

    this.adminApi.updateStoreStatus(storeId, 'ACTIVA').subscribe({
      next: () => {
        this.updatingStoreId.set(null);
        this.loadStores();
      },
      error: (err: unknown) => {
        this.updatingStoreId.set(null);
        this.actionError.set(extractErrorMessage(err, 'No se pudo reactivar la tienda.'));
      },
    });
  }

  /**
   * Validates and submits a new store registration to POST /api/admin/stores.
   */
  public submitCreateStore(): void {
    this.formSubmitted.set(true);
    this.formError.set(null);
    this.createdResult.set(null);

    if (this.storeForm.invalid) {
      return;
    }

    const raw = this.storeForm.getRawValue();
    this.creatingStore.set(true);

    this.adminApi
      .createStore({
        ruc: raw.ruc.trim(),
        businessName: raw.commercialName.trim(),
        commercialName: raw.commercialName.trim(),
        businessLine: raw.businessLine,
        address: raw.address.trim(),
        phone: raw.phone.trim(),
        adminEmail: raw.adminEmail.trim().toLowerCase(),
      })
      .subscribe({
        next: (response) => {
          this.creatingStore.set(false);
          this.createdResult.set(response);
          this.formSubmitted.set(false);
          this.storeForm.reset({
            ruc: '',
            commercialName: '',
            businessLine: 'Bodega',
            address: '',
            phone: '',
            adminEmail: '',
          });
          this.activeTab.set('ACTIVA');
          this.loadStores();
        },
        error: (err: unknown) => {
          this.creatingStore.set(false);
          this.formError.set(extractErrorMessage(err, 'No se pudo dar de alta la tienda.'));
        },
      });
  }

  /**
   * Copies the generated temporary password to the system clipboard.
   *
   * @param password Generated temporary password string.
   */
  public copyTempPassword(password: string): void {
    if (!password || !navigator.clipboard) {
      return;
    }
    void navigator.clipboard.writeText(password).then(() => {
      this.copiedPassword.set(true);
      setTimeout(() => this.copiedPassword.set(false), 2000);
    });
  }

  /**
   * Formats ISO date strings into DD/MM/YYYY for deactivation dates.
   *
   * @param isoDate ISO date string.
   * @returns Peruvian date string.
   */
  public formatDate(isoDate: string | null): string {
    return formatDateDDMMYYYY(isoDate);
  }

  /**
   * Formats ISO timestamps into DD/MM/YYYY HH:mm.
   *
   * @param isoDate ISO datetime string.
   * @returns Formatted date and time string.
   */
  public formatDateTime(isoDate: string | null | undefined): string {
    return formatDateTimeDDMMYYYY(isoDate);
  }

  /**
   * Fetches public store affiliation requests from GET /api/admin/stores/affiliations.
   */
  public loadAffiliations(): void {
    this.affiliationsState.set('loading');
    this.affiliationActionError.set(null);

    this.lifecycleApi.listAdminAffiliations().subscribe({
      next: (items) => {
        this.affiliations.set(items);
        this.affiliationsState.set('ready');
      },
      error: (err: unknown) => {
        this.affiliationsError.set(
          extractErrorMessage(err, 'No se pudieron consultar las solicitudes de afiliación.'),
        );
        this.affiliationsState.set('error');
      },
    });
  }

  /**
   * Approves a verified affiliation request and creates its store + admin account.
   *
   * @param affiliation Verified StoreAffiliationStatusResponse row.
   */
  public approveAffiliation(affiliation: StoreAffiliationStatusResponse): void {
    if (!affiliation.id) {
      return;
    }
    this.processingAffiliationId.set(affiliation.id);
    this.affiliationActionError.set(null);
    this.approvedAffiliation.set(null);

    this.lifecycleApi.approveAdminAffiliation(affiliation.id).subscribe({
      next: (res) => {
        this.processingAffiliationId.set(null);
        this.approvedAffiliation.set(res);
        this.loadAffiliations();
        this.loadStores();
      },
      error: (err: unknown) => {
        this.processingAffiliationId.set(null);
        this.affiliationActionError.set(
          extractErrorMessage(err, 'No se pudo aprobar la solicitud de afiliación.'),
        );
      },
    });
  }

  /**
   * Opens the native rejection modal for a store affiliation request.
   *
   * @param affiliation Affiliation row to reject.
   */
  public openRejectDialog(affiliation: StoreAffiliationStatusResponse): void {
    this.rejectReason = '';
    this.affiliationActionError.set(null);
    this.rejectingAffiliation.set(affiliation);
  }

  /**
   * Submits POST /api/admin/stores/affiliations/{id}/reject with the entered reason.
   */
  public confirmRejectAffiliation(): void {
    const target = this.rejectingAffiliation();
    const reason = this.rejectReason.trim();
    if (!target?.id || !reason) {
      return;
    }

    this.processingAffiliationId.set(target.id);
    this.affiliationActionError.set(null);

    this.lifecycleApi.rejectAdminAffiliation(target.id, { reason }).subscribe({
      next: () => {
        this.processingAffiliationId.set(null);
        this.rejectingAffiliation.set(null);
        this.loadAffiliations();
      },
      error: (err: unknown) => {
        this.processingAffiliationId.set(null);
        this.affiliationActionError.set(
          extractErrorMessage(err, 'No se pudo rechazar la solicitud de afiliación.'),
        );
      },
    });
  }

  public onRejectNativeClose(): void {
    if (this.rejectingAffiliation()) {
      this.rejectingAffiliation.set(null);
    }
  }

  public onRejectPointerDown(event: PointerEvent): void {
    const dialog = this.rejectDialogRef()?.nativeElement;
    if (dialog) {
      this.rejectStartedOutside = startDialogOutsidePointer(event, dialog);
    }
  }

  public onRejectPointerUp(event: PointerEvent): void {
    const dialog = this.rejectDialogRef()?.nativeElement;
    if (dialog && finishDialogOutsidePointer(this.rejectStartedOutside, event, dialog)) {
      this.rejectingAffiliation.set(null);
    }
    this.rejectStartedOutside = false;
  }
}
