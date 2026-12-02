import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { StoreClientsApiService } from '../../../core/api/store-clients-api.service';
import { StoreOperationsApiService } from '../../../core/api/store-operations-api.service';
import { AuthService } from '../../../core/auth/auth.service';
import {
  AccountPurchaseItem,
  AccountStatement,
  ClientSummary,
  CreditCondition,
  CurrencyCode,
  PaymentMethod,
  PaymentReceipt,
} from '../../../core/models/domain.models';
import {
  computePreviewRates,
  extractErrorMessage,
  formatCurrency,
  formatDateDDMMYYYY,
  formatDateTimeDDMMYYYY,
  formatRatePercent,
  toPercentRate,
} from '../../../core/utils/format.util';
import { PdfExportService } from '../../../core/utils/pdf-export.service';
import { isValidDigitalOperationNumber } from '../../../core/validators/credi-validators';
import {
  buildStatementWhatsAppMessage,
  buildWhatsAppUrl,
} from '../../../core/utils/whatsapp.util';
import { FieldHelpComponent } from '../../../shared/components/field-help/field-help.component';
import { OutlineIconComponent } from '../../../shared/components/outline-icon/outline-icon.component';
import { ShellLayoutComponent } from '../../../shared/components/shell-layout/shell-layout.component';
import { UiStateComponent } from '../../../shared/components/ui-state/ui-state.component';
import {
  formatInstallmentPlanLabel,
  formatPaymentMethodLabel,
  formatShortDateDDMM,
  getInitials,
} from '../../../shared/utils/ops-format.util';

/**
 * Screen 8: Store Client Account Statement (Estado de cuenta) matching Figure 8 and Table 28.
 */
@Component({
  selector: 'app-account-statement-page',
  standalone: true,
  imports: [
    FormsModule,
    OutlineIconComponent,
    ShellLayoutComponent,
    FieldHelpComponent,
    UiStateComponent,
  ],
  template: `
    <app-shell-layout pageTitle="Estado de cuenta" [contextSubtitle]="storeName()">
      <!-- Top Client Switcher -->
      <div class="credi-card p-3.5 lg:p-3 mb-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="flex-1 min-w-0">
          <div class="flex items-center justify-between gap-2 mb-1">
            <label for="account-client-select" class="text-xs font-bold uppercase tracking-wider text-muted">
              Cliente consultado
            </label>
            <app-field-help
              title="Estado de cuenta"
              description="Consulta la deuda exigible hoy, el desglose legal Art. 1257 C.C. y el historial cronológico de compras de cualquier cliente."
              fieldKey="account-client"
            />
          </div>
          <select
            id="account-client-select"
            [ngModel]="selectedClientId()"
            (ngModelChange)="onClientSelected($event)"
            [disabled]="clients().length === 0"
            data-testid="account-client-select"
            class="credi-input font-semibold"
          >
            @for (c of clients(); track c.id) {
              <option [value]="c.id">{{ c.fullName }} · {{ c.documentNumber }}</option>
            }
          </select>
        </div>
      </div>

      @if (clientsState() === 'loading' || statementState() === 'loading') {
        <app-ui-state mode="loading" title="Cargando estado de cuenta..." testIdPrefix="account-statement" />
      } @else if (clientsState() === 'error') {
        <app-ui-state
          mode="error"
          title="No se pudo cargar la cartera de clientes"
          [message]="clientsError()"
          testIdPrefix="account-statement"
          (action)="loadClients()"
        />
      } @else if (clients().length === 0) {
        <app-ui-state
          mode="empty"
          title="No hay clientes registrados"
          message="Registra al menos un cliente en tu tienda para consultar su estado de cuenta."
          actionLabel="Ir a Clientes"
          testIdPrefix="account-statement"
          (action)="goToClients()"
        />
      } @else if (statementState() === 'error') {
        <app-ui-state
          mode="error"
          title="No se pudo obtener el estado de cuenta"
          [message]="statementError()"
          testIdPrefix="account-statement"
          (action)="reloadStatement()"
        />
      } @else if (statement(); as st) {
        <!-- Client Header & View Mode Toggle -->
        <div class="credi-card p-4 lg:p-3.5 mb-3.5 lg:mb-4 space-y-3 lg:space-y-2.5">
          <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div class="flex items-start gap-3.5 min-w-0">
              <div class="w-12 h-12 rounded-full bg-emerald-soft text-emerald font-extrabold text-base flex items-center justify-center shrink-0">
                {{ initials(st.client.fullName) }}
              </div>
              <div class="min-w-0 space-y-1.5">
                <h1 class="text-xl font-extrabold text-ink truncate" data-testid="account-client-name">
                  {{ st.client.fullName }}
                </h1>
                <p class="text-xs text-slate tabular-nums">
                  {{ st.client.documentType }} {{ st.client.documentNumber }} · consulta
                  {{ formatDate(st.queryDate) }}
                </p>
                <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span
                    data-testid="account-health-badge"
                    class="px-2.5 py-0.5 rounded-[6px] text-xs font-semibold tabular-nums"
                    [class.bg-emerald-soft]="st.client.healthStatus === 'AL_DIA'"
                    [class.text-emerald]="st.client.healthStatus === 'AL_DIA'"
                    [class.bg-grace-bg]="st.client.healthStatus === 'CON_ATRASO'"
                    [class.text-grace-text]="st.client.healthStatus === 'CON_ATRASO'"
                    [class.bg-danger-bg]="st.client.healthStatus === 'BLOQUEADO'"
                    [class.text-danger]="st.client.healthStatus === 'BLOQUEADO'"
                  >
                    {{ healthBadgeLabel(st) }}
                  </span>
                  @if (st.cutOffDateTime) {
                    <span class="px-2.5 py-0.5 rounded-[6px] bg-gray-100 text-slate text-xs font-medium tabular-nums">
                      Corte {{ formatDate(st.cutOffDateTime) }}
                    </span>
                  }
                  @if (st.paymentDueDate) {
                    <span
                      class="px-2.5 py-0.5 rounded-[6px] text-xs font-semibold tabular-nums"
                      [class.bg-danger-bg]="st.overdueDays > 0"
                      [class.text-danger]="st.overdueDays > 0"
                      [class.bg-gray-100]="st.overdueDays <= 0"
                      [class.text-slate]="st.overdueDays <= 0"
                    >
                      {{ st.overdueDays > 0 ? 'Venció' : 'Pagar hasta' }} {{ formatDate(st.paymentDueDate) }}
                    </span>
                  }
                </div>
              </div>
            </div>

            <!-- Vista comercio / Vista cliente segmented switch -->
            <div
              role="tablist"
              aria-label="Modo de visualización de estado de cuenta"
              class="grid grid-cols-2 gap-1 p-1 rounded-[10px] bg-gray-100 border border-border shrink-0 sm:w-64"
            >
              <button
                type="button"
                role="tab"
                [attr.aria-selected]="viewMode() === 'STORE'"
                (click)="viewMode.set('STORE')"
                data-testid="account-view-store"
                class="min-h-[44px] px-3 rounded-[8px] text-xs font-semibold transition-all"
                [class.bg-white]="viewMode() === 'STORE'"
                [class.text-ink]="viewMode() === 'STORE'"
                [class.shadow-sm]="viewMode() === 'STORE'"
                [class.text-slate]="viewMode() !== 'STORE'"
              >
                Vista comercio
              </button>
              <button
                type="button"
                role="tab"
                [attr.aria-selected]="viewMode() === 'CLIENT'"
                (click)="viewMode.set('CLIENT')"
                data-testid="account-view-client"
                class="min-h-[44px] px-3 rounded-[8px] text-xs font-semibold transition-all"
                [class.bg-white]="viewMode() === 'CLIENT'"
                [class.text-ink]="viewMode() === 'CLIENT'"
                [class.shadow-sm]="viewMode() === 'CLIENT'"
                [class.text-slate]="viewMode() !== 'CLIENT'"
              >
                Vista cliente
              </button>
            </div>
          </div>
        </div>

        @if (viewMode() === 'STORE') {
          <!-- VISTA COMERCIO -->
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <!-- Left Column: Total Due Today + Line/Available + Legal Imputation -->
            <section class="lg:col-span-6 space-y-3.5 lg:space-y-3">
              <!-- TOTAL A PAGAR HOY Hero Box -->
              <div class="rounded-[12px] border-2 border-emerald bg-emerald-soft/45 p-4 lg:p-3.5 space-y-1">
                <p class="text-[11px] font-bold uppercase tracking-wider text-muted">
                  TOTAL A PAGAR HOY
                </p>
                <p
                  data-testid="account-total-due"
                  class="text-3xl sm:text-4xl font-extrabold text-ink tabular-nums"
                >
                  {{ formatMoney(st.totalDueToday, st.client.currency) }}
                </p>
                <p class="text-xs text-emerald font-medium tabular-nums">
                  @if (st.totalDueToday > 0 && st.paymentDueDate) {
                    Lista del {{ formatShortDate(st.paymentDueDate) }}
                    ({{ formatMoney(st.statementBaseTotal, st.client.currency) }})
                    @if (st.overdueDays > 0) {
                      + {{ st.overdueDays }} días de mora
                    }
                  } @else if ((st.upcomingCutoffsTotal ?? 0) > 0) {
                    {{ formatMoney(0, st.client.currency) }} exigible hoy. Sin listas vencidas.
                  } @else {
                    Sin listas pendientes de cobro a la fecha.
                  }
                </p>
              </div>

              @if (upcomingDisplayTotal(st) > 0) {
                <div
                  data-testid="account-upcoming-card"
                  class="credi-card p-4 lg:p-3 flex items-center justify-between gap-3"
                >
                  <div>
                    <p class="text-[11px] font-bold uppercase tracking-wider text-muted">
                      Por vencer
                    </p>
                    <p class="text-xs text-slate tabular-nums mt-0.5">
                      @if (upcomingDisplayDate(st); as dueDate) {
                        Vence {{ formatDate(dueDate) }}
                      } @else {
                        Cuotas o listas aún no exigibles
                      }
                    </p>
                    @if (!st.upcomingCutoffsTotal && st.projectedUpcomingTotal) {
                      <p data-testid="account-upcoming-projected" class="text-[11px] text-muted mt-0.5">
                        Proyectado · {{ st.projectedUpcomingItemCount ?? 0 }}
                        {{ st.projectedUpcomingItemCount === 1 ? 'obligación' : 'obligaciones' }}
                      </p>
                    }
                  </div>
                  <p
                    data-testid="account-upcoming-total"
                    class="text-xl font-extrabold text-ink tabular-nums shrink-0"
                  >
                    {{ formatMoney(upcomingDisplayTotal(st), st.client.currency) }}
                  </p>
                </div>
              }

              <!-- LINEA & DISPONIBLE -->
              <div class="grid grid-cols-2 gap-3">
                <div class="credi-card p-4 lg:p-3">
                  <p class="text-[11px] font-bold uppercase tracking-wider text-muted">LÍNEA</p>
                  <p
                    data-testid="account-credit-line"
                    class="text-xl font-extrabold text-ink tabular-nums mt-0.5"
                  >
                    {{ formatMoney(st.creditLine, st.client.currency) }}
                  </p>
                </div>
                <div class="credi-card p-4 lg:p-3">
                  <p class="text-[11px] font-bold uppercase tracking-wider text-muted">DISPONIBLE</p>
                  <p
                    data-testid="account-available-credit"
                    class="text-xl font-extrabold tabular-nums mt-0.5"
                    [class.text-emerald]="st.availableCredit > 0"
                    [class.text-danger]="st.availableCredit <= 0"
                  >
                    {{ formatMoney(st.availableCredit, st.client.currency) }}
                  </p>
                </div>
              </div>

              <!-- Desglose e imputacion -->
              <div class="credi-card p-4 lg:p-3.5 space-y-2" data-testid="account-imputation-card">
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <h2 class="text-base font-extrabold text-ink">Desglose e imputación</h2>
                    <p class="text-xs text-muted mt-0.5">
                      Orden legal: mora -&gt; interés -&gt; capital
                    </p>
                  </div>
                  <app-field-help
                    title="Orden legal de imputación (Art. 1257 C.C.)"
                    description="Por mandato del Art. 1257 del Código Civil, todo pago se aplica en este orden: 1. Interés moratorio, 2. Interés compensatorio y 3. Capital."
                    fieldKey="account-imputation"
                  />
                </div>

                <div class="divide-y divide-gray-100 text-sm tabular-nums">
                  <div class="py-2 lg:py-1.5 flex items-center justify-between">
                    <span class="text-slate">1 · Interés moratorio</span>
                    <span class="font-semibold text-ink" data-testid="account-imputation-mora">
                      {{ formatMoney(st.imputationBreakdown.mora, st.client.currency) }}
                    </span>
                  </div>
                  <div class="py-2 lg:py-1.5 flex items-center justify-between">
                    <span class="text-slate">2 · Interés compensatorio</span>
                    <span class="font-semibold text-ink" data-testid="account-imputation-comp">
                      {{ formatMoney(st.imputationBreakdown.interesCompensatorio, st.client.currency) }}
                    </span>
                  </div>
                  <div class="py-2 lg:py-1.5 flex items-center justify-between">
                    <span class="text-slate">3 · Capital</span>
                    <span class="font-semibold text-ink" data-testid="account-imputation-capital">
                      {{ formatMoney(st.imputationBreakdown.capital, st.client.currency) }}
                    </span>
                  </div>
                  <div class="pt-2 flex items-center justify-between text-base font-extrabold text-ink">
                    <span>Total</span>
                    <span data-testid="account-imputation-total">{{ formatMoney(st.imputationBreakdown.total, st.client.currency) }}</span>
                  </div>
                </div>
              </div>

              <!-- Payment History Card -->
              @if (st.payments.length > 0) {
                <div class="credi-card p-5 space-y-3" data-testid="account-payments-history">
                  <h2 class="text-base font-extrabold text-ink">Pagos registrados</h2>
                  <div class="space-y-2">
                    @for (pay of st.payments; track pay.paymentId) {
                      <div class="rounded-[10px] border border-border bg-paper p-3 text-xs space-y-1">
                        <div class="flex items-center justify-between font-bold text-ink tabular-nums">
                          <span>
                            {{ pay.receiptCode || pay.paymentId }} · {{ formatDateTime(pay.paymentDateTime) }} · {{ methodLabel(pay.paymentMethod) }}
                          </span>
                          <span class="text-emerald">{{ formatMoney(pay.totalAmount, pay.currency) }}</span>
                        </div>
                        <p class="text-muted tabular-nums">
                          Mora {{ pay.mora.toFixed(2) }} · Interés {{ pay.interesCompensatorio.toFixed(2) }}
                          · Capital {{ pay.capital.toFixed(2) }}
                          @if (pay.operationNumber) {
                            · Op. {{ pay.operationNumber }}
                          }
                        </p>
                      </div>
                    }
                  </div>
                </div>
              }
            </section>

            <!-- Right Column: Chronological Purchases + Registrar Pago -->
            <section class="lg:col-span-6 space-y-3.5 lg:space-y-3">
              <!-- Compras a credito -->
              <div class="space-y-2.5" data-testid="account-purchases-list">
                <div>
                  <h2 class="text-base font-extrabold text-ink">Compras a crédito</h2>
                  <p class="text-xs text-muted tabular-nums">
                    Ordenadas por fecha
                    @if (st.purchasesTotalElements !== undefined) {
                      · {{ st.purchasesTotalElements }} registradas
                    }
                  </p>
                </div>

                @if (st.purchases.length === 0) {
                  <app-ui-state
                    mode="empty"
                    title="Sin compras a crédito registradas"
                    message="Este cliente aún no registra consumos al crédito."
                    testIdPrefix="account-purchases"
                  />
                } @else {
                  @for (purchase of st.purchases; track purchase.id) {
                    <article
                      [attr.data-testid]="'account-purchase-' + purchase.ticketCode"
                      class="credi-card p-3.5 lg:p-3 space-y-1.5"
                    >
                      <div class="flex items-start justify-between gap-2">
                        <div class="min-w-0">
                          <p class="text-sm font-bold text-ink tabular-nums">
                            {{ formatShortDate(purchase.purchaseDate) }} · {{ purchase.ticketCode }}
                          </p>
                          <p class="text-xs text-slate mt-0.5">
                            {{ purchaseSubtitle(purchase, st.client.currency) }}
                          </p>
                        </div>
                        <span class="text-sm font-extrabold text-ink tabular-nums shrink-0">
                          {{ formatMoney(purchase.totalCredit, st.client.currency) }}
                        </span>
                      </div>

                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <span
                          [attr.data-testid]="'account-purchase-badge-' + purchase.ticketCode"
                          [class]="'px-2.5 py-0.5 rounded-[6px] text-[11px] font-semibold ' + purchaseBadgeClasses(purchase)"
                        >
                          {{ purchase.statusLabel }}
                        </span>

                        @if (purchase.schedule.length > 0) {
                          <button
                            type="button"
                            (click)="toggleSchedule(purchase.id)"
                            [attr.aria-expanded]="isScheduleExpanded(purchase.id)"
                            [attr.data-testid]="'account-toggle-schedule-' + purchase.ticketCode"
                            class="min-h-[44px] px-2.5 inline-flex items-center gap-1 text-xs font-semibold text-emerald hover:underline"
                          >
                            <span>{{ isScheduleExpanded(purchase.id) ? 'Ocultar cronograma' : 'Ver cronograma' }}</span>
                            <app-outline-icon
                              [name]="isScheduleExpanded(purchase.id) ? 'caret-up' : 'caret-down'"
                              [size]="15"
                            ></app-outline-icon>
                          </button>
                        }
                      </div>

                      @if (isScheduleExpanded(purchase.id) && purchase.schedule.length > 0) {
                        <div class="pt-2 border-t border-border space-y-1.5" [attr.data-testid]="'account-schedule-' + purchase.ticketCode">
                          @for (row of purchase.schedule; track row.period) {
                            <div class="rounded-[8px] bg-paper px-3 py-2 flex items-center justify-between gap-2 text-xs tabular-nums">
                              <div>
                                <p class="font-semibold text-ink">
                                  {{ row.isGrace ? 'Gracia' : 'Cuota ' + row.period }} · {{ formatDate(row.dueDate) }}
                                </p>
                                <p class="text-[11px] text-muted">
                                  Cap. {{ row.amortization.toFixed(2) }} · Int. {{ row.interest.toFixed(2) }}
                                  @if (row.status) {
                                    · {{ row.status }}
                                  }
                                </p>
                              </div>
                              <div class="text-right">
                                <p class="font-bold text-ink">{{ formatMoney(row.payment, st.client.currency) }}</p>
                                <p class="text-[11px] text-muted">Saldo {{ row.balance.toFixed(2) }}</p>
                              </div>
                            </div>
                          }
                        </div>
                      }
                    </article>
                  }
                }

                @if ((st.purchasesTotalPages ?? 1) > 1) {
                  <nav
                    aria-label="Paginación de compras"
                    data-testid="account-purchases-pagination"
                    class="flex items-center justify-between gap-3 pt-2"
                  >
                    <button
                      type="button"
                      (click)="goToPurchasesPage(purchasesPage() - 1)"
                      [disabled]="purchasesPage() <= 0"
                      data-testid="account-purchases-prev-btn"
                      class="credi-btn-secondary min-h-[44px] px-4 text-xs"
                    >
                      Anterior
                    </button>
                    <span
                      data-testid="account-purchases-page-info"
                      class="text-xs font-semibold text-slate tabular-nums"
                    >
                      Página {{ purchasesPage() + 1 }} de {{ st.purchasesTotalPages }}
                      ({{ st.purchasesTotalElements ?? st.purchases.length }})
                    </span>
                    <button
                      type="button"
                      (click)="goToPurchasesPage(purchasesPage() + 1)"
                      [disabled]="purchasesPage() + 1 >= (st.purchasesTotalPages ?? 1)"
                      data-testid="account-purchases-next-btn"
                      class="credi-btn-secondary min-h-[44px] px-4 text-xs"
                    >
                      Siguiente
                    </button>
                  </nav>
                }
              </div>

              <!-- Registrar pago inline card -->
              <div class="credi-card p-4 lg:p-3.5 space-y-3 lg:space-y-2.5" data-testid="account-payment-card">
                <h2 class="text-base font-extrabold text-ink">Registrar pago</h2>

                @if (paymentSuccess(); as receipt) {
                  <div
                    data-testid="account-pay-success"
                    class="rounded-[10px] border border-emerald-ring bg-emerald-soft p-3.5 space-y-1 text-xs text-ink"
                  >
                    <div class="flex items-center gap-2 font-bold text-emerald">
                      <app-outline-icon name="done" [size]="17"></app-outline-icon>
                      <span>Pago total registrado correctamente</span>
                    </div>
                    <p class="tabular-nums">
                      Importe: <strong>{{ formatMoney(receipt.allocation.total, receipt.currency) }}</strong>
                      · Nuevo disponible:
                      <strong class="text-emerald">
                        {{ formatMoney(receipt.availableCreditAfterPayment, receipt.currency) }}
                      </strong>
                    </p>
                  </div>
                }

                @if (paymentError()) {
                  <div
                    role="alert"
                    data-testid="account-pay-error"
                    class="rounded-[10px] border border-danger-border bg-danger-bg p-3 flex items-start gap-2 text-xs font-medium text-danger"
                  >
                    <app-outline-icon name="warning" [size]="16" class="shrink-0 mt-0.5"></app-outline-icon>
                    <span>{{ paymentError() }}</span>
                  </div>
                }

                @if (!st.oldestUnpaidCutOffId || st.totalDueToday <= 0) {
                  <div class="rounded-[10px] border border-emerald-ring bg-emerald-soft/60 p-3.5 text-xs text-emerald font-medium">
                    El cliente no tiene listas de corte exigibles pendientes de cobro.
                  </div>
                } @else {
                  <div>
                    <div class="flex items-center justify-between mb-1">
                      <label for="account-pay-amount" class="text-sm font-semibold text-ink">
                        Monto a pagar
                      </label>
                      <app-field-help
                        title="Pago total obligatorio (Art. 1221 C.C.)"
                        description="No se aceptan pagos parciales sobre una lista al corte. El monto exigible incluye mora e intereses compensatorios al día de hoy."
                        fieldKey="account-pay-amount"
                      />
                    </div>
                    <input
                      id="account-pay-amount"
                      type="text"
                      readonly
                      [value]="formatMoney(st.totalDueToday, st.client.currency)"
                      data-testid="account-pay-amount-input"
                      class="credi-input font-extrabold text-lg tabular-nums"
                    />
                    <p class="text-xs text-muted mt-1">
                      Pago total obligatorio. No se aceptan pagos parciales.
                    </p>
                  </div>

                  <div>
                    <div class="flex items-center justify-between mb-1">
                      <label for="account-pay-method" class="text-sm font-semibold text-ink">
                        Medio de pago
                      </label>
                      <app-field-help
                        title="Medio de pago"
                        description="Efectivo en caja, Yape/Plin o POS. Para Yape/Plin y POS debes ingresar el número de operación."
                        fieldKey="account-pay-method"
                      />
                    </div>
                    <select
                      id="account-pay-method"
                      [ngModel]="paymentMethod()"
                      (ngModelChange)="onMethodChange($event)"
                      data-testid="account-pay-method-select"
                      class="credi-input font-semibold"
                    >
                      <option value="EFECTIVO">Efectivo en caja</option>
                      <option value="YAPE_PLIN">Yape / Plin</option>
                      <option value="POS">POS</option>
                    </select>
                    <p class="text-xs text-muted mt-1">Queda registrado en el recibo y en auditoría.</p>
                  </div>

                  @if (paymentMethod() !== 'EFECTIVO') {
                    <div>
                      <label for="account-pay-op" class="block text-sm font-semibold text-ink mb-1">
                        N.º de operación <span class="text-danger">*</span>
                      </label>
                      <input
                        id="account-pay-op"
                        type="text"
                        maxlength="40"
                        [ngModel]="operationNumber()"
                        (ngModelChange)="operationNumber.set($event); paymentError.set(null)"
                        [attr.aria-invalid]="paymentError() ? 'true' : null"
                        placeholder="OP-778219"
                        data-testid="account-pay-operation-input"
                        class="credi-input tabular-nums"
                        [class.border-danger]="!!paymentError()"
                      />
                      <p class="text-xs text-muted mt-1">Obligatorio en Yape/Plin y POS (4 a 40 caracteres).</p>
                    </div>
                  }

                  <button
                    type="button"
                    (click)="submitInlinePayment()"
                    [disabled]="paying()"
                    data-testid="account-pay-submit-btn"
                    class="credi-btn-primary w-full min-h-[44px]"
                  >
                    {{ paying() ? 'Registrando pago...' : 'Confirmar pago total' }}
                  </button>
                }

                <div class="grid grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    (click)="downloadPdf(st)"
                    data-testid="account-pdf-btn"
                    class="credi-btn-secondary w-full"
                  >
                    <app-outline-icon name="pdf" [size]="16"></app-outline-icon>
                    <span>PDF</span>
                  </button>
                  <a
                    [href]="whatsappUrl(st)"
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="account-whatsapp-btn"
                    class="credi-btn-secondary w-full"
                  >
                    <app-outline-icon name="comment" [size]="16"></app-outline-icon>
                    <span>WhatsApp</span>
                  </a>
                </div>
              </div>
            </section>
          </div>
        } @else {
          <!-- VISTA CLIENTE (Counter Preview matching Screen 10) -->
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start" data-testid="account-client-preview">
            <section class="lg:col-span-6 space-y-4">
              <div class="rounded-[12px] border border-grace-border bg-grace-bg p-5 space-y-3">
                <p class="text-xs font-semibold text-slate">Debes pagar hoy</p>
                <p class="text-4xl font-extrabold text-ink tabular-nums">
                  {{ formatMoney(st.totalDueToday, st.client.currency) }}
                </p>
                @if (st.paymentDueDate && st.totalDueToday > 0) {
                  <p class="text-xs text-grace-text font-medium tabular-nums">
                    {{
                      st.overdueDays > 0
                        ? 'Venció el ' + formatDate(st.paymentDueDate) + ' · ' + st.overdueDays + ' días de atraso'
                        : 'Vence el ' + formatDate(st.paymentDueDate)
                    }}
                  </p>
                } @else if ((st.upcomingCutoffsTotal ?? 0) > 0) {
                  <p class="text-xs text-slate font-medium tabular-nums">
                    {{ formatMoney(0, st.client.currency) }} exigible hoy. Estás al día.
                  </p>
                }
                <div class="pt-2 border-t border-grace-border space-y-1.5 text-xs tabular-nums">
                  <div class="flex justify-between">
                    <span class="text-slate">Interés por mora</span>
                    <span class="font-semibold text-ink">{{ formatMoney(st.imputationBreakdown.mora, st.client.currency) }}</span>
                  </div>
                  <div class="flex justify-between">
                    <span class="text-slate">Interés compensatorio</span>
                    <span class="font-semibold text-ink">{{ formatMoney(st.imputationBreakdown.interesCompensatorio, st.client.currency) }}</span>
                  </div>
                  <div class="flex justify-between">
                    <span class="text-slate">Capital</span>
                    <span class="font-semibold text-ink">{{ formatMoney(st.imputationBreakdown.capital, st.client.currency) }}</span>
                  </div>
                </div>
                <p class="pt-2 border-t border-grace-border text-xs text-grace-text font-medium">
                  Se paga el total en la tienda; no se aceptan pagos parciales.
                </p>
              </div>

              @if (upcomingDisplayTotal(st) > 0) {
                <div
                  data-testid="account-client-upcoming-card"
                  class="credi-card p-4 flex items-center justify-between gap-3"
                >
                  <div>
                    <p class="text-xs font-bold uppercase tracking-wider text-muted">Por vencer</p>
                    <p class="text-xs text-slate tabular-nums mt-0.5">
                      @if (upcomingDisplayDate(st); as dueDate) {
                        Vence {{ formatDate(dueDate) }}
                      } @else {
                        Cuotas o listas aún no exigibles
                      }
                    </p>
                    @if (!st.upcomingCutoffsTotal && st.projectedUpcomingTotal) {
                      <p class="text-[11px] text-muted mt-0.5">
                        Proyectado · {{ st.projectedUpcomingItemCount ?? 0 }}
                        {{ st.projectedUpcomingItemCount === 1 ? 'obligación' : 'obligaciones' }}
                      </p>
                    }
                  </div>
                  <p class="text-lg font-extrabold text-ink tabular-nums shrink-0">
                    {{ formatMoney(upcomingDisplayTotal(st), st.client.currency) }}
                  </p>
                </div>
              }

              <div class="credi-card p-5 space-y-2.5">
                <p class="text-xs font-semibold text-slate">Crédito disponible</p>
                <p class="text-2xl font-extrabold text-ink tabular-nums">
                  {{ formatMoney(st.availableCredit, st.client.currency) }}
                </p>
                <div class="w-full h-2.5 rounded-full bg-gray-100 overflow-hidden">
                  <div
                    class="h-full rounded-full bg-emerald transition-all"
                    [style.width.%]="availablePercent(st.availableCredit, st.creditLine)"
                  ></div>
                </div>
                <p class="text-xs text-muted tabular-nums">
                  De una línea de {{ formatMoney(st.creditLine, st.client.currency) }}
                </p>
              </div>
            </section>

            <section class="lg:col-span-6 space-y-4">
              <div class="credi-card p-5 space-y-3">
                <h2 class="text-base font-extrabold text-ink">Mis compras a crédito</h2>
                @for (purchase of st.purchases; track purchase.id) {
                  <div class="rounded-[10px] border border-border p-3 space-y-1">
                    <div class="flex justify-between text-sm font-bold text-ink tabular-nums">
                      <span>{{ formatShortDate(purchase.purchaseDate) }} · {{ purchase.summaryDescription }}</span>
                      <span>{{ formatMoney(purchase.totalCredit, st.client.currency) }}</span>
                    </div>
                    <p class="text-xs text-slate">
                      {{ purchaseSubtitle(purchase, st.client.currency) }} · {{ purchase.statusLabel }}
                    </p>
                  </div>
                }
                <button
                  type="button"
                  (click)="downloadPdf(st)"
                  class="credi-btn-secondary w-full"
                >
                  <app-outline-icon name="pdf" [size]="16"></app-outline-icon>
                  <span>Descargar estado de cuenta (PDF)</span>
                </button>
              </div>

              <div class="credi-card p-5 space-y-3">
                <h2 class="text-base font-extrabold text-ink">Mis condiciones</h2>
                <div class="grid grid-cols-2 gap-3 text-xs tabular-nums">
                  <div>
                    <p class="text-muted">Tasa (TEA)</p>
                    <p class="text-sm font-extrabold text-ink mt-0.5">{{ formatRate(conditionCompTea(st.activeCondition), 2) }}</p>
                  </div>
                  <div>
                    <p class="text-muted">Mora (TEA)</p>
                    <p class="text-sm font-extrabold text-ink mt-0.5">{{ formatRate(conditionMoraTea(st.activeCondition), 2) }}</p>
                  </div>
                  <div>
                    <p class="text-muted">Corte</p>
                    <p class="text-sm font-extrabold text-ink mt-0.5">
                      Día {{ padDay(st.activeCondition.cutoffDay) }} · {{ st.activeCondition.cutoffTime.slice(0, 5) }}
                    </p>
                  </div>
                  <div>
                    <p class="text-muted">Pago</p>
                    <p class="text-sm font-extrabold text-ink mt-0.5">Día {{ padDay(st.activeCondition.paymentDay) }}</p>
                  </div>
                  <div>
                    <p class="text-muted">Línea</p>
                    <p class="text-sm font-extrabold text-ink mt-0.5">{{ formatMoney(st.creditLine, st.client.currency) }}</p>
                  </div>
                  <div>
                    <p class="text-muted">Plazo máximo</p>
                    <p class="text-sm font-extrabold text-ink mt-0.5">{{ st.activeCondition.maxInstallments }} meses</p>
                  </div>
                </div>
              </div>
            </section>
          </div>
        }
      }
    </app-shell-layout>
  `,
})
export class AccountStatementPageComponent implements OnInit {
  private readonly clientsApi = inject(StoreClientsApiService);
  private readonly opsApi = inject(StoreOperationsApiService);
  private readonly authService = inject(AuthService);
  private readonly pdfExport = inject(PdfExportService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  /** Loaded store client summaries. */
  public readonly clients = signal<ClientSummary[]>([]);

  /** Client list loading state. */
  public readonly clientsState = signal<'loading' | 'ready' | 'error'>('loading');

  /** Client list load error detail. */
  public readonly clientsError = signal('');

  /** Currently selected client UUID. */
  public readonly selectedClientId = signal('');

  /** Loaded account statement for the selected client. */
  public readonly statement = signal<AccountStatement | null>(null);

  /** Statement loading state. */
  public readonly statementState = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');

  /** Statement load error detail. */
  public readonly statementError = signal('');

  /** Active perspective toggle ('STORE' = Vista comercio, 'CLIENT' = Vista cliente). */
  public readonly viewMode = signal<'STORE' | 'CLIENT'>('STORE');

  /** Zero-based page index for paginated purchases history. */
  public readonly purchasesPage = signal(0);

  /** Number of purchases requested per page. */
  public readonly purchasesSize = 20;

  /** Set of purchase IDs whose installment schedule drawer is expanded. */
  public readonly expandedPurchaseIds = signal<Set<string>>(new Set());

  /** Inline payment method selection. */
  public readonly paymentMethod = signal<PaymentMethod>('EFECTIVO');

  /** Conditional operation reference number for YAPE_PLIN / POS. */
  public readonly operationNumber = signal('');

  /** Inline payment submission flag. */
  public readonly paying = signal(false);

  /** Inline payment error text. */
  public readonly paymentError = signal<string | null>(null);

  /** Latest emitted payment receipt from inline collection. */
  public readonly paymentSuccess = signal<PaymentReceipt | null>(null);

  /** Selected client summary computed from clients(). */
  public readonly activeClientSummary = computed(
    () => this.clients().find((c) => c.id === this.selectedClientId()) ?? null,
  );

  /**
   * Initializes store clients list and loads the requested or default client statement.
   */
  public ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const routeId = params.get('clientId');
      if (routeId && this.clients().length > 0 && routeId !== this.selectedClientId()) {
        this.loadStatement(routeId);
      }
    });
    this.loadClients();
  }

  /**
   * Returns authenticated store commercial name.
   *
   * @returns Store commercial name.
   */
  public storeName(): string {
    return this.authService.user()?.storeName || 'Mi tienda';
  }

  /**
   * Queries GET /api/store/clients and selects route clientId or default client.
   */
  public loadClients(): void {
    this.clientsState.set('loading');
    this.clientsError.set('');

    this.clientsApi.listClients().subscribe({
      next: (items) => {
        this.clients.set(items);
        this.clientsState.set('ready');

        const routeClientId = this.route.snapshot.paramMap.get('clientId');
        const qpClientId = this.route.snapshot.queryParamMap.get('clientId');
        const preferred =
          (routeClientId && items.some((c) => c.id === routeClientId) ? routeClientId : null) ??
          (qpClientId && items.some((c) => c.id === qpClientId) ? qpClientId : null) ??
          items[0]?.id ??
          '';

        if (preferred) {
          this.loadStatement(preferred);
        }
      },
      error: (err: unknown) => {
        this.clientsError.set(
          extractErrorMessage(err, 'No se pudo cargar el padrón de clientes.'),
        );
        this.clientsState.set('error');
      },
    });
  }

  /**
   * Switches active client and loads their account statement.
   *
   * @param clientId Selected client UUID.
   */
  public onClientSelected(clientId: string): void {
    if (!clientId) {
      return;
    }
    this.paymentSuccess.set(null);
    this.paymentError.set(null);
    this.operationNumber.set('');
    this.expandedPurchaseIds.set(new Set());
    this.purchasesPage.set(0);
    this.loadStatement(clientId, 0);
  }

  /**
   * Navigates to a specific purchases page for the active client.
   *
   * @param page Zero-based page index.
   */
  public goToPurchasesPage(page: number): void {
    const clientId = this.selectedClientId();
    const totalPages = this.statement()?.purchasesTotalPages ?? 1;
    if (!clientId || page < 0 || page >= totalPages) {
      return;
    }
    this.loadStatement(clientId, page);
  }

  /**
   * Retries loading the currently selected client's statement.
   */
  public reloadStatement(): void {
    if (this.selectedClientId()) {
      this.loadStatement(this.selectedClientId(), this.purchasesPage());
    }
  }

  /**
   * Toggles visibility of a purchase's French amortization schedule.
   *
   * @param purchaseId Purchase UUID.
   */
  public toggleSchedule(purchaseId: string): void {
    this.expandedPurchaseIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(purchaseId)) {
        next.delete(purchaseId);
      } else {
        next.add(purchaseId);
      }
      return next;
    });
  }

  /**
   * Indicates whether a purchase schedule drawer is expanded.
   *
   * @param purchaseId Purchase UUID.
   * @returns True when expanded.
   */
  public isScheduleExpanded(purchaseId: string): boolean {
    return this.expandedPurchaseIds().has(purchaseId);
  }

  /**
   * Updates payment method and clears operation error state.
   *
   * @param method Target PaymentMethod.
   */
  public onMethodChange(method: PaymentMethod): void {
    this.paymentMethod.set(method);
    this.paymentError.set(null);
    if (method === 'EFECTIVO') {
      this.operationNumber.set('');
    }
  }

  /**
   * Registers a mandatory full payment (Art. 1221 C.C.) via POST /api/store/payments.
   */
  public submitInlinePayment(): void {
    const st = this.statement();
    if (!st || !st.oldestUnpaidCutOffId || st.totalDueToday <= 0) {
      return;
    }
    const method = this.paymentMethod();
    const op = this.operationNumber().trim();
    if (method === 'YAPE_PLIN' || method === 'POS') {
      if (!op) {
        this.paymentError.set('Ingresa el número de operación para pagos con Yape/Plin o POS.');
        return;
      }
      if (!isValidDigitalOperationNumber(op)) {
        this.paymentError.set(
          'El número de operación debe tener entre 4 y 40 caracteres (letras, números o guion, ej. OP-778219).',
        );
        return;
      }
    }

    this.paying.set(true);
    this.paymentError.set(null);
    this.paymentSuccess.set(null);

    this.opsApi
      .registerPayment({
        cutOffId: st.oldestUnpaidCutOffId,
        amountReceived: st.totalDueToday,
        paymentMethod: method,
        operationNumber: method === 'EFECTIVO' ? null : op,
      })
      .subscribe({
        next: (receipt) => {
          this.paying.set(false);
          this.paymentSuccess.set(receipt);
          this.operationNumber.set('');
          this.loadStatement(st.client.id);
        },
        error: (err: unknown) => {
          this.paying.set(false);
          this.paymentError.set(
            extractErrorMessage(err, 'No se pudo confirmar el pago total.'),
          );
        },
      });
  }

  /**
   * Exports the loaded account statement as a PDF via PdfExportService.
   *
   * @param st AccountStatement record.
   */
  public downloadPdf(st: AccountStatement): void {
    this.pdfExport.exportAccountStatement(st);
  }

  /**
   * Builds a prefilled WhatsApp URL summarizing the client's account statement.
   *
   * @param st AccountStatement record.
   * @returns Encoded https://wa.me URL.
   */
  public whatsappUrl(st: AccountStatement): string {
    return buildWhatsAppUrl(st.client.phone, buildStatementWhatsAppMessage(st));
  }

  /**
   * Navigates to the store clients screen when no clients exist yet.
   */
  public goToClients(): void {
    void this.router.navigate(['/store/clients']);
  }

  /**
   * Formats health badge text matching Figure 8 status chips.
   *
   * @param st AccountStatement record.
   * @returns Spanish health badge label.
   */
  public healthBadgeLabel(st: AccountStatement): string {
    if (st.client.healthStatus === 'BLOQUEADO') {
      return 'Bloqueado';
    }
    if (st.overdueDays > 0 || st.client.healthStatus === 'CON_ATRASO') {
      return st.overdueDays > 0 ? `Con atraso · ${st.overdueDays} días` : 'Con atraso';
    }
    return 'Al día';
  }

  /**
   * Builds descriptive purchase summary subtitle matching Figure 8.
   *
   * @param purchase AccountPurchaseItem row.
   * @param currency Currency code ('PEN' | 'USD').
   * @returns Spanish description line.
   */
  public purchaseSubtitle(purchase: AccountPurchaseItem, currency: CurrencyCode): string {
    if (purchase.modality === 'CUOTAS') {
      const nonGrace = (purchase.schedule ?? []).filter((row) => !row.isGrace);
      const lastInstallment = nonGrace.length > 0 ? nonGrace[nonGrace.length - 1].payment : null;
      const planLabel = formatInstallmentPlanLabel(
        purchase.installments,
        purchase.constantInstallment ?? 0,
        lastInstallment,
        currency,
      );
      return `${purchase.summaryDescription} · ${planLabel}`;
    }
    const totalWithInt = purchase.singlePaymentTotalWithInterest ?? purchase.totalCredit;
    const dueStr = this.formatShortDate(purchase.singlePaymentDueDate);
    return `${purchase.summaryDescription} · pago único · ${this.formatMoney(totalWithInt, currency)} con interés al ${dueStr}`;
  }

  /**
   * Resolves semantic Tailwind badge classes for a purchase status label.
   *
   * @param purchase AccountPurchaseItem row.
   * @returns Distinct semantic pill classes (sky-blue for Pendiente al corte, green Al día, amber Con atraso, red Vencida).
   */
  public purchaseBadgeClasses(purchase: AccountPurchaseItem): string {
    const label = (purchase.statusLabel ?? '').toLowerCase();
    if (label.includes('vencid') || label.includes('bloquead') || purchase.overdueInstallmentNumber !== null) {
      return 'bg-danger-bg text-danger border border-danger-border';
    }
    if (label.includes('atraso')) {
      return 'bg-grace-bg text-grace-text border border-grace-border';
    }
    if (label.includes('al d') || label.includes('pagad') || label.includes('cancelad')) {
      return 'bg-emerald-soft text-emerald border border-emerald-ring';
    }
    if (label.includes('pendiente') || label.includes('por vencer')) {
      return 'bg-sky-50 text-sky-700 border border-sky-200';
    }
    return 'bg-gray-100 text-slate border border-border';
  }

  /**
   * Checks whether a purchase status label denotes overdue installment or payment.
   *
   * @param purchase AccountPurchaseItem row.
   * @returns True if overdue text is present.
   */
  public isPurchaseOverdue(purchase: AccountPurchaseItem): boolean {
    const label = (purchase.statusLabel ?? '').toLowerCase();
    return label.includes('vencid') || label.includes('atraso') || purchase.overdueInstallmentNumber !== null;
  }

  /**
   * Checks whether a purchase is already settled.
   *
   * @param purchase AccountPurchaseItem row.
   * @returns True if cancelled/paid.
   */
  public isPurchaseSettled(purchase: AccountPurchaseItem): boolean {
    const label = (purchase.statusLabel ?? '').toLowerCase();
    return label.includes('pagad') || label.includes('cancelad');
  }

  /**
   * Computes remaining available credit percentage for the Vista cliente bar.
   *
   * @param available Available credit amount.
   * @param limit Approved credit limit.
   * @returns Clamped percentage 0..100.
   */
  public availablePercent(available: number, limit: number): number {
    if (limit <= 0) {
      return 0;
    }
    return Math.min(100, Math.max(0, (available / limit) * 100));
  }

  /**
   * Resolves compensatory annual effective rate from CreditCondition.
   *
   * @param cond Active CreditCondition.
   * @returns Decimal annual effective rate.
   */
  public conditionCompTea(cond: CreditCondition): number {
    if (cond.compAnnualEffectiveRateDecimal !== undefined && cond.compAnnualEffectiveRateDecimal !== null) {
      return cond.compAnnualEffectiveRateDecimal;
    }
    return computePreviewRates(
      cond.compRateType,
      cond.compRatePeriod,
      toPercentRate(cond.compRateDecimal),
      cond.compCapDays,
    ).tea;
  }

  /**
   * Resolves moratory annual effective rate from CreditCondition.
   *
   * @param cond Active CreditCondition.
   * @returns Decimal annual effective rate.
   */
  public conditionMoraTea(cond: CreditCondition): number {
    if (cond.moraAnnualEffectiveRateDecimal !== undefined && cond.moraAnnualEffectiveRateDecimal !== null) {
      return cond.moraAnnualEffectiveRateDecimal;
    }
    return computePreviewRates(
      cond.moraRateType,
      cond.moraRatePeriod,
      toPercentRate(cond.moraRateDecimal),
      cond.moraCapDays,
    ).tea;
  }

  /**
   * Computes two-letter uppercase client initials.
   *
   * @param fullName Full name string.
   * @returns Initials string.
   */
  public initials(fullName: string): string {
    return getInitials(fullName);
  }

  /**
   * Translates PaymentMethod codes into Spanish labels.
   *
   * @param method PaymentMethod enum.
   * @returns Readable Spanish method name.
   */
  public methodLabel(method: PaymentMethod): string {
    return formatPaymentMethodLabel(method);
  }

  /**
   * Formats monetary amounts using Credi currency conventions.
   *
   * @param amount Monetary amount.
   * @param currency Currency code ('PEN' | 'USD').
   * @returns Formatted currency text.
   */
  public formatMoney(amount: number, currency: CurrencyCode = 'PEN'): string {
    return formatCurrency(amount, currency);
  }

  /**
   * Formats decimal rates as percentages.
   *
   * @param decimalRate Decimal fraction rate.
   * @param decimals Precision digits.
   * @returns Percentage text.
   */
  public formatRate(decimalRate: number, decimals: number): string {
    return formatRatePercent(decimalRate, decimals);
  }

  /**
   * Formats ISO dates into DD/MM/YYYY.
   *
   * @param isoValue ISO date string.
   * @returns Peruvian date string.
   */
  /**
   * Upcoming total: billed cutoffs first, falling back to the projected (unbilled) amount.
   *
   * @param st account statement
   * @returns amount shown in the "Por vencer" card
   */
  public upcomingDisplayTotal(st: AccountStatement): number {
    return st.upcomingCutoffsTotal || st.projectedUpcomingTotal || 0;
  }

  /**
   * Upcoming due date matching {@link upcomingDisplayTotal}.
   *
   * @param st account statement
   * @returns ISO due date or null
   */
  public upcomingDisplayDate(st: AccountStatement): string | null {
    return st.nextUpcomingDueDate || st.projectedUpcomingDueDate || null;
  }

  public formatDate(isoValue: string | null | undefined): string {
    return formatDateDDMMYYYY(isoValue);
  }

  /**
   * Formats ISO dates into short DD/MM.
   *
   * @param isoValue ISO date string.
   * @returns Short DD/MM string.
   */
  public formatShortDate(isoValue: string | null | undefined): string {
    return formatShortDateDDMM(isoValue);
  }

  /**
   * Formats ISO timestamps into DD/MM/YYYY HH:mm.
   *
   * @param isoValue ISO datetime string.
   * @returns Formatted timestamp string.
   */
  public formatDateTime(isoValue: string): string {
    return formatDateTimeDDMMYYYY(isoValue);
  }

  /**
   * Zero-pads day numbers to 2 digits.
   *
   * @param day Day integer 1..28.
   * @returns Two-digit string.
   */
  public padDay(day: number): string {
    return String(day).padStart(2, '0');
  }

  private loadStatement(clientId: string, page = this.purchasesPage()): void {
    this.selectedClientId.set(clientId);
    this.purchasesPage.set(page);
    this.statementState.set('loading');
    this.statementError.set('');

    this.clientsApi.getAccountStatement(clientId, page, this.purchasesSize).subscribe({
      next: (st) => {
        this.statement.set(st);
        if (st.purchasesPage !== undefined) {
          this.purchasesPage.set(st.purchasesPage);
        }
        this.statementState.set('ready');
      },
      error: (err: unknown) => {
        this.statementError.set(
          extractErrorMessage(err, 'No se pudo cargar el estado de cuenta del cliente.'),
        );
        this.statementState.set('error');
      },
    });
  }
}
