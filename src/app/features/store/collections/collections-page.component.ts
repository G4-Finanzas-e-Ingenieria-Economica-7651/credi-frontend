import { Component, computed, effect, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { StoreClientsApiService } from '../../../core/api/store-clients-api.service';
import { StoreOperationsApiService } from '../../../core/api/store-operations-api.service';
import { AuthService } from '../../../core/auth/auth.service';
import { OperationalClockService } from '../../../core/clock/operational-clock.service';
import {
  ClientSummary,
  CollectionPendingSummary,
  CurrencyCode,
  EarlySettlementOption,
  PaymentMethod,
  PaymentReceipt,
} from '../../../core/models/domain.models';
import {
  extractErrorMessage,
  formatCurrency,
  formatDateDDMMYYYY,
  formatDateTimeDDMMYYYY,
  formatRatePercent,
} from '../../../core/utils/format.util';
import { isValidDigitalOperationNumber } from '../../../core/validators/credi-validators';
import {
  buildPaymentReceiptWhatsAppMessage,
  buildWhatsAppUrl,
} from '../../../core/utils/whatsapp.util';
import { FieldHelpComponent } from '../../../shared/components/field-help/field-help.component';
import { OutlineIconComponent } from '../../../shared/components/outline-icon/outline-icon.component';
import { ShellLayoutComponent } from '../../../shared/components/shell-layout/shell-layout.component';
import { UiStateComponent } from '../../../shared/components/ui-state/ui-state.component';
import {
  formatPaymentMethodLabel,
  getInitials,
  normalizeText,
} from '../../../shared/utils/ops-format.util';

/**
 * Screen 9: Collections & Legal Waterfall Allocation (Cobranza) matching Figure 9 and Table 29.
 */
@Component({
  selector: 'app-collections-page',
  standalone: true,
  imports: [
    FormsModule,
    OutlineIconComponent,
    ShellLayoutComponent,
    FieldHelpComponent,
    UiStateComponent,
  ],
  template: `
    <app-shell-layout pageTitle="Cobranza" [contextSubtitle]="storeName() + ' · Caja principal'">
      <!-- Header -->
      <div class="flex flex-wrap items-center justify-between gap-3 mb-5 print:hidden">
        <div>
          <p class="text-xs font-medium text-slate tabular-nums">
            {{ storeName() }} · {{ todayLabel() }} · Caja principal
          </p>
          <h1 class="text-2xl font-extrabold text-ink tracking-tight">Cobranza</h1>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          @if (operationalClock.isFixedClock()) {
            <span
              data-testid="collections-fixed-clock-badge"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-border bg-white text-xs font-semibold text-slate tabular-nums"
            >
              <app-outline-icon name="clock" [size]="14"></app-outline-icon>
              <span>Fecha operativa: {{ operationalClock.operationalDateLabel() }}</span>
            </span>
          }
          <span
            data-testid="collections-cashbox-badge"
            class="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-soft border border-emerald-ring text-xs font-bold text-emerald"
          >
            <span class="w-2 h-2 rounded-full bg-emerald" aria-hidden="true"></span>
            <span>Caja abierta</span>
          </span>
        </div>
      </div>

      @if (clientsState() === 'loading') {
        <app-ui-state mode="loading" title="Cargando clientes de cobranza..." testIdPrefix="collections-init" />
      } @else if (clientsState() === 'error') {
        <app-ui-state
          mode="error"
          title="No se pudo cargar la cartera de cobranza"
          [message]="clientsError()"
          testIdPrefix="collections-init"
          (action)="loadClients()"
        />
      } @else if (clients().length === 0) {
        <app-ui-state
          mode="empty"
          title="No tienes clientes registrados"
          message="Registra clientes y ventas a crédito para gestionar cobranzas en caja."
          actionLabel="Ir a Clientes"
          testIdPrefix="collections-init"
          (action)="goToClients()"
        />
      } @else {
        <!-- Emitted Official Receipt View (printable) -->
        @if (receipt(); as emitted) {
          <section
            data-testid="collections-receipt-card"
            class="credi-card p-6 mb-6 space-y-5 border-2 border-emerald print:border print:shadow-none"
          >
            <div class="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-border">
              <div class="flex items-start gap-3">
                <div class="w-10 h-10 rounded-full bg-emerald-soft text-emerald flex items-center justify-center shrink-0 print:hidden">
                  <app-outline-icon name="done" [size]="22"></app-outline-icon>
                </div>
                <div>
                  <p class="text-xs font-bold uppercase tracking-wider text-emerald">
                    Comprobante de cobro emitido
                  </p>
                  <h2 class="text-xl font-extrabold text-ink mt-0.5">
                    {{ emitted.storeName }}
                  </h2>
                  <p
                    class="text-sm font-bold text-emerald tabular-nums mt-0.5"
                    data-testid="collections-receipt-code"
                  >
                    Comprobante {{ emitted.receiptCode || emitted.paymentId }}
                  </p>
                  <p class="text-xs text-slate tabular-nums">
                    {{ formatDateTime(emitted.paymentDateTime) }}
                  </p>
                </div>
              </div>
              <span class="px-3 py-1 rounded-full bg-emerald-soft text-emerald text-xs font-bold">
                Cancelado (Art. 1221 C.C.)
              </span>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div class="space-y-1">
                <p class="text-xs text-muted">Cliente</p>
                <p class="font-bold text-ink">{{ emitted.clientName }}</p>
                <p class="text-xs text-slate tabular-nums">
                  {{ emitted.clientCode }} · Doc. {{ emitted.documentNumber }}
                </p>
              </div>
              <div class="space-y-1">
                <p class="text-xs text-muted">Medio de pago</p>
                <p class="font-bold text-ink">{{ methodLabel(emitted.paymentMethod) }}</p>
                @if (emitted.operationNumber) {
                  <p class="text-xs text-slate tabular-nums">N.º operación: {{ emitted.operationNumber }}</p>
                }
              </div>
            </div>

            <div class="rounded-[10px] border border-border bg-paper p-4 space-y-2 text-sm tabular-nums">
              <p class="text-xs font-bold uppercase tracking-wider text-muted">
                Imputación legal (Art. 1257 C.C.)
              </p>
              <div class="flex justify-between">
                <span class="text-slate">1. Interés moratorio</span>
                <span class="font-semibold text-ink">{{ formatMoney(emitted.allocation.mora, emitted.currency) }}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-slate">2. Interés compensatorio</span>
                <span class="font-semibold text-ink">
                  {{ formatMoney(emitted.allocation.interesCompensatorio, emitted.currency) }}
                </span>
              </div>
              <div class="flex justify-between">
                <span class="text-slate">3. Capital</span>
                <span class="font-semibold text-ink">{{ formatMoney(emitted.allocation.capital, emitted.currency) }}</span>
              </div>
              <div class="pt-2 border-t border-border flex justify-between text-base font-extrabold text-ink">
                <span>Total recibido</span>
                <span class="text-emerald">{{ formatMoney(emitted.allocation.total, emitted.currency) }}</span>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-3 text-xs tabular-nums">
              <div class="rounded-[10px] border border-border p-3">
                <p class="text-muted">Saldo de la lista</p>
                <p class="text-base font-extrabold text-ink mt-0.5">
                  {{ formatMoney(emitted.remainingCutoffBalance, emitted.currency) }}
                </p>
              </div>
              <div class="rounded-[10px] border border-emerald-ring bg-emerald-soft/50 p-3">
                <p class="text-emerald font-semibold">Disponible tras el cobro</p>
                <p class="text-base font-extrabold text-emerald mt-0.5">
                  {{ formatMoney(emitted.availableCreditAfterPayment, emitted.currency) }}
                </p>
              </div>
            </div>

            <div class="flex flex-col sm:flex-row gap-3 pt-2 print:hidden">
              <a
                [href]="receiptWhatsappUrl(emitted)"
                target="_blank"
                rel="noopener noreferrer"
                data-testid="collections-receipt-whatsapp-btn"
                class="credi-btn-secondary flex-1"
              >
                <app-outline-icon name="comment" [size]="17"></app-outline-icon>
                <span>Enviar por WhatsApp</span>
              </a>
              <button
                type="button"
                (click)="printTicket()"
                data-testid="collections-receipt-print-btn"
                class="credi-btn-secondary flex-1"
              >
                <app-outline-icon name="print" [size]="17"></app-outline-icon>
                <span>Imprimir ticket</span>
              </button>
              <button
                type="button"
                (click)="resetAfterReceipt()"
                data-testid="collections-next-client-btn"
                class="credi-btn-primary flex-1"
              >
                Siguiente cobranza
              </button>
            </div>
          </section>
        }

        @if (!receipt() && pendingSummary(); as summary) {
          <section
            data-testid="collections-pending-print-ticket"
            class="hidden print:block space-y-3 text-xs text-black tabular-nums"
          >
            <header class="text-center border-b border-black pb-2">
              <p class="text-base font-extrabold">{{ storeName() }}</p>
              <p class="font-bold uppercase">Ticket de deuda pendiente</p>
              <p>Fecha de evaluación: {{ formatDate(summary.evaluationDate || selectedPaymentDate()) }}</p>
            </header>
            <div>
              <p class="font-bold">{{ summary.clientName }}</p>
              <p>{{ summary.clientCode }} · Doc. {{ summary.documentNumber }}</p>
              <p>Vencimiento: {{ formatDate(summary.paymentDueDate) }} · Días de atraso: {{ summary.overdueDays }}</p>
              @if (summary.compensatoryRateLabel) {
                <p>Tasa compensatoria: {{ summary.compensatoryRateLabel }}</p>
              }
              @if (summary.moratoryRateLabel) {
                <p>Tasa moratoria: {{ summary.moratoryRateLabel }}</p>
              }
            </div>
            <p class="text-base font-extrabold border-y border-black py-1 flex justify-between">
              <span>Total a pagar hoy</span>
              <span data-testid="collections-pending-print-total">
                {{ formatMoney(summary.totalDueToday, summary.currency) }}
              </span>
            </p>
            <div class="space-y-0.5">
              <p class="font-bold">Imputación (Art. 1257 C.C.)</p>
              <p class="flex justify-between">
                <span>1. Interés moratorio</span>
                <span>{{ formatMoney(summary.imputationBreakdown.mora, summary.currency) }}</span>
              </p>
              <p class="flex justify-between">
                <span>2. Interés compensatorio</span>
                <span>{{ formatMoney(summary.imputationBreakdown.interesCompensatorio, summary.currency) }}</span>
              </p>
              <p class="flex justify-between pl-3">
                <span>Original / atraso</span>
                <span>
                  {{ formatMoney(originalCompAmount(summary), summary.currency) }} /
                  {{ formatMoney(summary.overdueCompensatoryInterest ?? 0, summary.currency) }}
                </span>
              </p>
              <p class="flex justify-between">
                <span>3. Capital</span>
                <span>{{ formatMoney(summary.imputationBreakdown.capital, summary.currency) }}</span>
              </p>
            </div>
            @if ((summary.items ?? []).length > 0) {
              <table class="w-full border-collapse">
                <thead>
                  <tr class="border-b border-black text-left">
                    <th class="py-1">Ticket</th>
                    <th>Compra</th>
                    <th>Días</th>
                    <th class="text-right">Capital</th>
                    <th class="text-right">C. orig.</th>
                    <th class="text-right">C. atraso</th>
                  </tr>
                </thead>
                <tbody>
                  @for (item of summary.items ?? []; track item.ticketCode + '-' + $index) {
                    <tr class="border-b border-gray-300">
                      <td class="py-1">{{ item.ticketCode }}</td>
                      <td>{{ formatDate(item.purchaseDate) }}</td>
                      <td>{{ item.originalDays }}{{ item.overdueDays > 0 ? ' + ' + item.overdueDays : '' }}</td>
                      <td class="text-right">{{ formatMoney(item.capital, summary.currency) }}</td>
                      <td class="text-right">{{ formatMoney(item.originalCompensatory, summary.currency) }}</td>
                      <td class="text-right">{{ formatMoney(item.overdueCompensatory, summary.currency) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            }
            <div class="space-y-0.5">
              <p class="flex justify-between">
                <span>Línea de crédito</span>
                <span>{{ formatMoney(summary.creditLimit, summary.currency) }}</span>
              </p>
              <p class="flex justify-between">
                <span>Disponible</span>
                <span>{{ formatMoney(summary.availableCredit, summary.currency) }}</span>
              </p>
              <p class="flex justify-between">
                <span>Disponible proyectado</span>
                <span>{{ formatMoney(summary.availableCreditAfterPayment, summary.currency) }}</span>
              </p>
            </div>
          </section>
        }

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start print:hidden">
          <!-- Left Column: Client Search + Pending Summary + Locked Amount -->
          <section class="lg:col-span-6 space-y-4">
            <!-- Cliente a cobrar Card -->
            <div class="credi-card p-5 space-y-3">
              <div class="flex items-center justify-between gap-2">
                <label for="collections-search" class="text-sm font-bold text-ink">
                  Cliente a cobrar
                </label>
                <app-field-help
                  title="Cliente a cobrar"
                  description="Busca por DNI de 8 dígitos o nombre del cliente para cargar su lista al corte impaga más antigua."
                  fieldKey="col-client"
                />
              </div>

              <search aria-label="Buscar cliente a cobrar">
                <div class="credi-input-group">
                  <span class="credi-input-group-addon">
                    <app-outline-icon name="search" [size]="18"></app-outline-icon>
                  </span>
                  <input
                    id="collections-search"
                    type="search"
                    [ngModel]="searchTerm()"
                    (ngModelChange)="onSearchChange($event)"
                    placeholder="DNI de 8 digitos o nombre"
                    autocorrect="off"
                    autocapitalize="none"
                    spellcheck="false"
                    data-testid="collections-search-input"
                    class="credi-input-group-control"
                  />
                </div>
              </search>

              <select
                aria-label="Seleccionar cliente a cobrar"
                [ngModel]="selectedClientId()"
                (ngModelChange)="onClientSelected($event)"
                data-testid="collections-client-select"
                class="credi-input font-semibold"
              >
                @for (c of filteredClients(); track c.id) {
                  <option [value]="c.id">
                    {{ c.documentNumber }} · {{ c.fullName }}
                  </option>
                }
              </select>
              <p class="text-xs text-muted">DNI de 8 dígitos o nombre.</p>
            </div>

            <!-- Fecha de evaluacion selector -->
            @if (selectedClientId()) {
              <form
                (ngSubmit)="recalculatePending()"
                aria-label="Fecha de evaluación de cobranza"
                class="credi-card p-5 space-y-2.5"
              >
                <div class="flex items-center justify-between gap-2">
                  <label for="collections-payment-date" class="text-sm font-bold text-ink">
                    Fecha de evaluación
                  </label>
                  <app-field-help
                    title="Fecha de evaluación"
                    description="Permite recalcular intereses compensatorios, mora y liquidación anticipada a una fecha específica."
                    fieldKey="col-eval-date"
                  />
                </div>
                <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <input
                    id="collections-payment-date"
                    name="paymentDate"
                    type="date"
                    [ngModel]="selectedPaymentDate()"
                    (ngModelChange)="onPaymentDateChange($event)"
                    aria-describedby="collections-payment-date-help"
                    data-testid="collections-payment-date-input"
                    class="credi-input tabular-nums flex-1 min-w-0"
                  />
                  <button
                    type="submit"
                    [disabled]="pendingState() === 'loading'"
                    data-testid="collections-recalculate-btn"
                    class="credi-btn-secondary min-h-[44px] shrink-0"
                  >
                    Recalcular
                  </button>
                </div>
                <p id="collections-payment-date-help" class="text-xs text-muted">
                  Calcula intereses y liquidación anticipada a la fecha elegida.
                </p>
              </form>
            }

            @if (pendingState() === 'loading') {
              <app-ui-state mode="loading" title="Consultando lista pendiente..." testIdPrefix="collections-pending" />
            } @else if (pendingState() === 'error') {
              <app-ui-state
                mode="error"
                title="No se pudo consultar la cobranza del cliente"
                [message]="pendingError()"
                testIdPrefix="collections-pending"
                (action)="reloadPending()"
              />
            } @else if (pendingState() === 'empty' || !pendingSummary()) {
              @if (noOverdueSummary(); as noDue) {
                <div class="credi-card p-5 space-y-4" data-testid="collections-pending-empty">
                  <div class="flex items-start justify-between gap-3">
                    <div class="flex items-center gap-3 min-w-0">
                      <div class="w-11 h-11 rounded-full bg-emerald-soft text-emerald font-extrabold text-sm flex items-center justify-center shrink-0">
                        {{ initials(noDue.clientName) }}
                      </div>
                      <div class="min-w-0">
                        <h2 class="text-base font-extrabold text-ink truncate">
                          Sin listas vencidas
                        </h2>
                        <p class="text-xs text-slate truncate">{{ noDue.clientName }}</p>
                      </div>
                    </div>
                    <span class="shrink-0 px-2.5 py-1 rounded-[6px] text-xs font-semibold bg-emerald-soft text-emerald">
                      Al día
                    </span>
                  </div>

                  <div class="py-2 text-center space-y-1">
                    <p class="text-[11px] font-bold uppercase tracking-wider text-muted">
                      TOTAL A PAGAR HOY
                    </p>
                    <p
                      data-testid="collections-total-due"
                      class="text-3xl sm:text-4xl font-extrabold text-ink tabular-nums"
                    >
                      {{ formatMoney(0, noDue.currency) }}
                    </p>
                  </div>

                  <div
                    data-testid="collections-rate-badge"
                    class="rounded-[8px] border border-border bg-paper px-3 py-2 text-xs text-slate flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums"
                  >
                    <span class="font-semibold text-ink">{{ compensatoryBadgeLabel(noDue) }}</span>
                    @if (noDue.moratoryRateLabel) {
                      <span>Mora: {{ noDue.moratoryRateLabel }}</span>
                    }
                  </div>

                  @if ((noDue.upcomingCutOffTotal ?? 0) > 0) {
                    <div
                      data-testid="collections-upcoming-info"
                      class="rounded-[10px] border border-border bg-paper p-3.5 text-xs text-slate space-y-1 tabular-nums"
                    >
                      <p class="font-bold text-ink">
                        Por vencer (informativo):
                        {{ formatMoney(noDue.upcomingCutOffTotal ?? 0, noDue.currency) }}
                      </p>
                      @if (noDue.upcomingPaymentDueDate) {
                        <p>Vence el {{ formatDate(noDue.upcomingPaymentDueDate) }}</p>
                      }
                    </div>
                  } @else {
                    <p class="text-xs text-slate text-center">
                      Este cliente está al día y no tiene cortes vencidos por cancelar.
                    </p>
                  }

                  <button
                    type="button"
                    (click)="goToAccountStatement()"
                    data-testid="collections-pending-action-btn"
                    class="credi-btn-secondary w-full min-h-[44px]"
                  >
                    Ver estado de cuenta
                  </button>
                </div>
              } @else {
                <app-ui-state
                  mode="empty"
                  title="Sin listas vencidas"
                  message="Este cliente está al día y no tiene cortes vencidos por cancelar (S/ 0.00 exigible hoy)."
                  actionLabel="Ver estado de cuenta"
                  testIdPrefix="collections-pending"
                  (action)="goToAccountStatement()"
                />
              }
            } @else if (pendingSummary(); as summary) {
              <!-- Client Pending Summary Card -->
              <div class="credi-card p-5 space-y-4" data-testid="collections-summary-card">
                <div class="flex items-start justify-between gap-3">
                  <div class="flex items-center gap-3 min-w-0">
                    <div class="w-11 h-11 rounded-full bg-emerald-soft text-emerald font-extrabold text-sm flex items-center justify-center shrink-0">
                      {{ initials(summary.clientName) }}
                    </div>
                    <div class="min-w-0">
                      <h2 class="text-base font-extrabold text-ink truncate">
                        {{ summary.clientName }}
                      </h2>
                      <p class="text-xs text-slate tabular-nums">
                        Lista con pago al {{ formatDate(summary.paymentDueDate) }}
                      </p>
                    </div>
                  </div>
                  <span
                    class="shrink-0 px-2.5 py-1 rounded-[6px] text-xs font-semibold tabular-nums"
                    [class.bg-grace-bg]="summary.overdueDays > 0"
                    [class.text-grace-text]="summary.overdueDays > 0"
                    [class.bg-emerald-soft]="summary.overdueDays <= 0"
                    [class.text-emerald]="summary.overdueDays <= 0"
                  >
                    {{ summary.overdueDays > 0 ? summary.overdueDays + ' días de mora' : 'Al día' }}
                  </span>
                </div>

                <div class="py-3 text-center space-y-1">
                  <p class="text-[11px] font-bold uppercase tracking-wider text-muted">
                    TOTAL A PAGAR HOY
                  </p>
                  <p
                    data-testid="collections-total-due"
                    class="text-3xl sm:text-4xl font-extrabold text-ink tabular-nums"
                  >
                    {{ formatMoney(summary.totalDueToday, summary.currency) }}
                  </p>
                  <p class="text-xs text-slate tabular-nums">
                    Mora {{ summary.imputationBreakdown.mora.toFixed(2) }} + interés
                    {{ summary.imputationBreakdown.interesCompensatorio.toFixed(2) }} + capital
                    {{ summary.imputationBreakdown.capital.toFixed(2) }}
                  </p>
                </div>

                <div
                  data-testid="collections-rate-badge"
                  class="rounded-[8px] border border-border bg-paper px-3 py-2 text-xs text-slate flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums"
                >
                  <span class="font-semibold text-ink">{{ compensatoryBadgeLabel(summary) }}</span>
                  @if (summary.moratoryRateLabel) {
                    <span>Mora: {{ summary.moratoryRateLabel }}</span>
                  }
                </div>

                <div class="grid grid-cols-2 gap-3">
                  <div class="rounded-[10px] border border-border bg-paper p-3">
                    <p class="text-[11px] text-muted font-medium">Línea</p>
                    <p class="text-base font-extrabold text-ink tabular-nums mt-0.5">
                      {{ formatMoney(summary.creditLimit, summary.currency) }}
                    </p>
                  </div>
                  <div class="rounded-[10px] border border-border bg-paper p-3">
                    <p class="text-[11px] text-muted font-medium">Disponible</p>
                    <p class="text-base font-extrabold text-emerald tabular-nums mt-0.5">
                      {{ formatMoney(summary.availableCredit, summary.currency) }}
                    </p>
                  </div>
                </div>
              </div>

              <!-- Locked Monto a cobrar Card -->
              <div class="credi-card p-5 space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                  <label for="collections-amount-input" class="text-sm font-bold text-ink">
                    Monto a cobrar
                  </label>
                  <app-field-help
                    title="Monto a cobrar (Art. 1221 C.C.)"
                    description="El monto a cobrar ya viene calculado y no se puede editar. Segun el Art. 1221 C.C., no se aceptan pagos parciales salvo autorizacion legal o contractual."
                    fieldKey="col-amount"
                  />
                </div>

                <div class="rounded-[10px] border-2 border-emerald bg-white px-4 py-2 flex items-center justify-between gap-3">
                  <div class="flex items-center gap-2 min-w-0 flex-1">
                    <span class="text-lg font-extrabold text-ink">
                      {{ summary.currency === 'USD' ? 'US$' : 'S/' }}
                    </span>
                    <input
                      id="collections-amount-input"
                      type="text"
                      readonly
                      [value]="summary.totalDueToday.toFixed(2)"
                      data-testid="collections-amount-input"
                      class="w-full min-h-[44px] text-2xl font-extrabold text-ink tabular-nums bg-transparent border-none outline-none cursor-not-allowed"
                    />
                  </div>
                  <span class="shrink-0 px-3 py-1 rounded-full bg-emerald-soft border border-emerald-ring text-xs font-bold text-emerald">
                    Pago total
                  </span>
                </div>
                <p class="text-xs text-muted">
                  Segun Art. 1221 C.C., no se aceptan pagos parciales salvo autorizacion legal o contractual.
                </p>
              </div>
            }
          </section>

          <!-- Right Column: Payment Method + Imputation Bars + Emit Receipt -->
          <section class="lg:col-span-6 space-y-4">
            @if (pendingState() === 'ready' && pendingSummary(); as summary) {
              <!-- Medio de pago + N.o de operacion -->
              <div class="credi-card p-5 space-y-4">
                <div>
                  <div class="flex items-center justify-between gap-2 mb-2">
                    <span class="text-sm font-bold text-ink">Medio de pago</span>
                    <app-field-help
                      title="Medio de pago"
                      description="Elige Efectivo, Yape / Plin o POS. Se imprime en el comprobante y queda registrado en auditoría."
                      fieldKey="col-method"
                    />
                  </div>

                  <div class="grid grid-cols-3 gap-2.5" role="tablist" aria-label="Medio de pago en caja">
                    @for (method of paymentMethods; track method.value) {
                      <button
                        type="button"
                        role="tab"
                        [attr.aria-selected]="selectedMethod() === method.value"
                        (click)="selectMethod(method.value)"
                        [attr.data-testid]="'collections-method-' + method.value"
                        class="min-h-[48px] px-2.5 rounded-[10px] border text-xs sm:text-sm font-semibold transition-all"
                        [class.border-2]="selectedMethod() === method.value"
                        [class.border-emerald]="selectedMethod() === method.value"
                        [class.bg-emerald-soft]="selectedMethod() === method.value"
                        [class.text-emerald]="selectedMethod() === method.value"
                        [class.border-border]="selectedMethod() !== method.value"
                        [class.bg-white]="selectedMethod() !== method.value"
                        [class.text-ink]="selectedMethod() !== method.value"
                      >
                        {{ method.label }}
                      </button>
                    }
                  </div>
                  <p class="text-xs text-muted mt-1.5">Se imprime en el comprobante.</p>
                </div>

                @if (selectedMethod() !== 'EFECTIVO') {
                  <div>
                    <div class="flex items-center justify-between mb-1">
                      <label for="collections-op-input" class="text-sm font-bold text-ink">
                        N.º de operación <span class="text-danger">*</span>
                      </label>
                      <app-field-help
                        title="Número de operación"
                        description="Código de operación Yape, Plin o número de voucher POS. Es obligatorio cuando el pago no es en efectivo."
                        fieldKey="col-op-number"
                      />
                    </div>
                    <input
                      id="collections-op-input"
                      type="text"
                      maxlength="40"
                      [ngModel]="operationNumber()"
                      (ngModelChange)="operationNumber.set($event); submitError.set(null)"
                      [attr.aria-invalid]="submitError() ? 'true' : null"
                      placeholder="OP-778219"
                      data-testid="collections-operation-input"
                      class="credi-input tabular-nums"
                      [class.border-danger]="!!submitError()"
                    />
                    <p class="text-xs text-muted mt-1">Obligatorio en Yape/Plin y POS (4 a 40 caracteres).</p>
                  </div>
                }
              </div>

              <!-- Imputacion · Art. 1257 C.C. Card with 3 Proportional Bars -->
              <div class="credi-card p-5 space-y-4" data-testid="collections-imputation-card">
                <div class="flex items-center justify-between gap-2">
                  <h2 class="text-base font-extrabold text-ink tabular-nums">
                    Imputación · {{ formatMoney(summary.totalDueToday, summary.currency) }}
                  </h2>
                  <span class="text-xs font-medium text-muted">Art. 1257 C.C.</span>
                </div>
                <p class="text-xs text-slate">
                  Credi no cobra gastos ni portes (S/ 0.00); el pago cubre 1. Interes moratorio, 2. Interes compensatorio y 3. Capital.
                </p>

                <!-- 1. Interes moratorio (amber #B45309) -->
                <div class="space-y-1.5">
                  <div class="flex items-center justify-between text-xs sm:text-sm tabular-nums">
                    <span class="font-medium text-ink">1. Interés moratorio</span>
                    <span class="font-bold text-ink">
                      {{ formatMoney(summary.imputationBreakdown.mora, summary.currency) }}
                    </span>
                  </div>
                  <div class="w-full h-2.5 rounded-full bg-gray-100 overflow-hidden">
                    <div
                      data-testid="collections-bar-mora"
                      class="h-full rounded-full bg-grace-text transition-all"
                      [style.width.%]="barPercent(summary.imputationBreakdown.mora, summary.totalDueToday)"
                    ></div>
                  </div>
                </div>

                <!-- 2. Interes compensatorio (blue #2563EB) -->
                <div class="space-y-1.5">
                  <div class="flex items-center justify-between text-xs sm:text-sm tabular-nums">
                    <span class="font-medium text-ink">2. Interés compensatorio</span>
                    <span class="font-bold text-ink">
                      {{ formatMoney(summary.imputationBreakdown.interesCompensatorio, summary.currency) }}
                    </span>
                  </div>
                  @if ((summary.overdueCompensatoryInterest ?? 0) > 0) {
                    <p
                      data-testid="collections-comp-breakdown"
                      class="text-xs text-slate tabular-nums"
                    >
                      Original {{ formatMoney(originalCompAmount(summary), summary.currency) }} + atraso
                      ({{ summary.overdueDays }} días)
                      {{ formatMoney(summary.overdueCompensatoryInterest ?? 0, summary.currency) }}
                    </p>
                  }
                  <div class="w-full h-2.5 rounded-full bg-gray-100 overflow-hidden">
                    <div
                      data-testid="collections-bar-comp"
                      class="h-full rounded-full bg-comp-blue transition-all"
                      [style.width.%]="
                        barPercent(summary.imputationBreakdown.interesCompensatorio, summary.totalDueToday)
                      "
                    ></div>
                  </div>
                </div>

                <!-- 3. Capital (emerald #116A4B) -->
                <div class="space-y-1.5">
                  <div class="flex items-center justify-between text-xs sm:text-sm tabular-nums">
                    <span class="font-medium text-ink">3. Capital</span>
                    <span class="font-bold text-ink">
                      {{ formatMoney(summary.imputationBreakdown.capital, summary.currency) }}
                    </span>
                  </div>
                  <div class="w-full h-2.5 rounded-full bg-gray-100 overflow-hidden">
                    <div
                      data-testid="collections-bar-capital"
                      class="h-full rounded-full bg-emerald transition-all"
                      [style.width.%]="barPercent(summary.imputationBreakdown.capital, summary.totalDueToday)"
                    ></div>
                  </div>
                </div>

                <!-- Projected Balances -->
                <div class="pt-3 border-t border-border grid grid-cols-2 gap-3 tabular-nums">
                  <div>
                    <p class="text-xs text-muted">Saldo de la lista</p>
                    <p class="text-base font-extrabold text-ink mt-0.5">
                      {{ formatMoney(summary.projectedRemainingCutoffBalance, summary.currency) }}
                    </p>
                  </div>
                  <div>
                    <p class="text-xs text-muted">Disponible tras el cobro</p>
                    <p
                      data-testid="collections-projected-available"
                      class="text-base font-extrabold text-emerald mt-0.5"
                    >
                      {{ formatMoney(summary.availableCreditAfterPayment, summary.currency) }}
                    </p>
                  </div>
                </div>
              </div>

              @if (submitError()) {
                <div
                  role="alert"
                  data-testid="collections-submit-error"
                  class="rounded-[10px] border border-danger-border bg-danger-bg p-3 flex items-start gap-2 text-xs font-medium text-danger"
                >
                  <app-outline-icon name="warning" [size]="16" class="shrink-0 mt-0.5"></app-outline-icon>
                  <span>{{ submitError() }}</span>
                </div>
              }

              <!-- Submit & Secondary Actions -->
              <div class="space-y-3">
                <button
                  type="button"
                  (click)="registerPayment(summary)"
                  [disabled]="submitting()"
                  data-testid="collections-submit-btn"
                  class="credi-btn-primary w-full min-h-[48px]"
                >
                  {{ submitting() ? 'Registrando cobro...' : 'Registrar cobro y emitir comprobante' }}
                </button>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <a
                    [href]="pendingWhatsappUrl(summary)"
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="collections-whatsapp-btn"
                    class="credi-btn-secondary w-full"
                  >
                    <app-outline-icon name="comment" [size]="16"></app-outline-icon>
                    <span>Enviar por WhatsApp</span>
                  </a>
                  <button
                    type="button"
                    (click)="printTicket()"
                    data-testid="collections-print-btn"
                    class="credi-btn-secondary w-full"
                  >
                    <app-outline-icon name="print" [size]="16"></app-outline-icon>
                    <span>Imprimir ticket</span>
                  </button>
                </div>
              </div>
            }
          </section>
        </div>

        <!-- Full-Width Breakdown Table: Detalle de obligaciones del corte -->
        @if (pendingState() === 'ready' && pendingSummary(); as summary) {
          @if ((summary.items?.length ?? 0) > 0) {
            <section class="credi-card p-5 mt-6 space-y-3 print:hidden">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 id="collections-items-caption" class="text-base font-extrabold text-ink">
                    Detalle de obligaciones del corte
                  </h2>
                  <p class="text-xs text-muted">
                    Desglose por operación al {{ formatDate(summary.evaluationDate || selectedPaymentDate()) }}.
                  </p>
                </div>
                <span class="text-xs font-semibold text-slate tabular-nums">
                  {{ summary.items?.length ?? 0 }} {{ (summary.items?.length ?? 0) === 1 ? 'ítem' : 'ítems' }}
                </span>
              </div>

              <div
                tabindex="0"
                role="region"
                aria-labelledby="collections-items-caption"
                data-testid="collections-items-table"
                class="credi-responsive-table-wrap"
              >
                <table class="credi-responsive-table text-xs sm:text-sm tabular-nums">
                  <thead class="bg-paper text-left text-xs font-bold uppercase tracking-wider text-muted border-b border-border">
                    <tr>
                      <th scope="col" class="py-2.5 px-3">Ticket / Concepto</th>
                      <th scope="col" class="py-2.5 px-3">Fecha compra</th>
                      <th scope="col" class="py-2.5 px-3">Días (orig. + atraso)</th>
                      <th scope="col" class="py-2.5 px-3 text-right">Capital</th>
                      <th scope="col" class="py-2.5 px-3 text-right">Comp. orig.</th>
                      <th scope="col" class="py-2.5 px-3 text-right">Comp. atraso</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-border">
                    @for (item of summary.items ?? []; track item.ticketCode + '-' + $index) {
                      <tr class="hover:bg-paper/60">
                        <th scope="row" class="py-3 px-3 font-bold text-ink text-left align-top">
                          <span class="block">{{ item.ticketCode }}</span>
                          <span class="block text-xs font-normal text-slate">
                            {{ item.description }} · {{ item.itemType }}
                          </span>
                        </th>
                        <td data-label="Fecha compra" class="py-3 px-3 text-slate align-top">
                          {{ formatDate(item.purchaseDate) }}
                        </td>
                        <td data-label="Días (orig. + atraso)" class="py-3 px-3 text-slate align-top">
                          {{ item.originalDays }}d{{ item.overdueDays > 0 ? ' + ' + item.overdueDays + 'd atr.' : '' }}
                        </td>
                        <td data-label="Capital" class="py-3 px-3 text-right font-semibold text-ink align-top">
                          {{ formatMoney(item.capital, summary.currency) }}
                        </td>
                        <td data-label="Comp. orig." class="py-3 px-3 text-right font-semibold text-ink align-top">
                          {{ formatMoney(item.originalCompensatory, summary.currency) }}
                        </td>
                        <td
                          data-label="Comp. atraso"
                          class="py-3 px-3 text-right font-bold align-top"
                          [class.text-comp-blue]="item.overdueCompensatory > 0"
                          [class.text-slate]="item.overdueCompensatory <= 0"
                        >
                          {{ formatMoney(item.overdueCompensatory, summary.currency) }}
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </section>
          }
        }

        <!-- Separate Section: Pago anticipado (Liquidacion a hoy) -->
        @if ((pendingState() === 'ready' || pendingState() === 'empty') && activeSummary(); as active) {
          @if ((active.earlySettlementOptions?.length ?? 0) > 0) {
            <section
              data-testid="collections-early-settlement-section"
              class="credi-card p-5 mt-6 space-y-4 print:hidden"
            >
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 class="text-base font-extrabold text-ink">
                    Pago anticipado (Liquidación a hoy)
                  </h2>
                  <p class="text-xs text-slate mt-0.5">
                    Cobra únicamente los días efectivos transcurridos desde la compra hasta la fecha de evaluación.
                  </p>
                </div>
                <span class="px-2.5 py-1 rounded-full bg-emerald-soft border border-emerald-ring text-xs font-bold text-emerald tabular-nums">
                  {{ active.earlySettlementOptions?.length ?? 0 }}
                  {{ (active.earlySettlementOptions?.length ?? 0) === 1 ? 'opción' : 'opciones' }}
                </span>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                @for (option of active.earlySettlementOptions ?? []; track option.targetId) {
                  <article
                    [attr.data-testid]="'collections-early-option-' + option.targetId"
                    class="rounded-[12px] border border-border bg-paper/70 p-4 space-y-3 flex flex-col justify-between"
                  >
                    <div class="space-y-2.5">
                      <div class="flex flex-wrap items-start justify-between gap-2">
                        <div class="min-w-0">
                          <p class="text-sm font-extrabold text-ink tabular-nums">
                            {{ option.ticketCode }}
                          </p>
                          <p class="text-xs text-slate break-words">
                            {{ option.description }}
                          </p>
                        </div>
                        <span class="shrink-0 px-2.5 py-0.5 rounded-[6px] bg-white border border-border text-[11px] font-semibold text-slate">
                          {{ option.targetType === 'CORTE' ? 'Lista por vencer' : 'Compra sin corte' }}
                        </span>
                      </div>

                      @if (option.elapsedDays === 0) {
                        <span
                          data-testid="collections-early-zero-days-badge"
                          class="inline-flex items-center px-2.5 py-1 rounded-[6px] bg-emerald-soft border border-emerald-ring text-xs font-bold text-emerald tabular-nums"
                        >
                          0 días = {{ formatMoney(0, active.currency) }} interés
                        </span>
                      }

                      <div class="grid grid-cols-2 gap-2.5 text-xs tabular-nums pt-1">
                        <div>
                          <p class="text-muted">Fecha compra</p>
                          <p class="font-semibold text-ink">{{ formatDate(option.purchaseDate) }}</p>
                        </div>
                        <div>
                          <p class="text-muted">Vence el</p>
                          <p class="font-semibold text-ink">{{ formatDate(option.scheduledDueDate) }}</p>
                        </div>
                        <div>
                          <p class="text-muted">Días transcurridos</p>
                          <p class="font-semibold text-ink">
                            {{ option.elapsedDays }} de {{ option.scheduledDays }} días
                          </p>
                        </div>
                        <div>
                          <p class="text-muted">Ahorro vs. vencimiento</p>
                          <p class="font-bold text-emerald">
                            {{ formatMoney(option.savings, active.currency) }}
                          </p>
                        </div>
                      </div>

                      <div class="rounded-[10px] border border-border bg-white px-3.5 py-2.5 flex items-center justify-between gap-2 tabular-nums">
                        <span class="text-xs font-semibold text-slate">Total a liquidar hoy</span>
                        <span class="text-lg font-extrabold text-ink">
                          {{ formatMoney(option.totalToPayToday, active.currency) }}
                        </span>
                      </div>
                    </div>

                    @if (activeEarlyOptionId() !== option.targetId) {
                      <button
                        type="button"
                        (click)="openEarlySettlement(option)"
                        [attr.data-testid]="'collections-early-settle-btn-' + option.targetId"
                        class="credi-btn-primary w-full min-h-[44px]"
                      >
                        Liquidar anticipadamente
                      </button>
                    } @else {
                      <div
                        [attr.data-testid]="'collections-early-settle-panel-' + option.targetId"
                        class="rounded-[10px] border border-emerald-ring bg-white p-3.5 space-y-3"
                      >
                        <p class="text-xs font-bold text-ink">
                          Confirmar medio de pago · {{ formatMoney(option.totalToPayToday, active.currency) }}
                        </p>

                        <div
                          class="grid grid-cols-3 gap-2"
                          role="tablist"
                          aria-label="Medio de pago para liquidación anticipada"
                        >
                          @for (method of paymentMethods; track method.value) {
                            <button
                              type="button"
                              role="tab"
                              [attr.aria-selected]="earlyMethod() === method.value"
                              (click)="selectEarlyMethod(method.value)"
                              [attr.data-testid]="'collections-early-method-' + method.value"
                              class="min-h-[44px] px-2 rounded-[8px] border text-xs font-semibold transition-all"
                              [class.border-2]="earlyMethod() === method.value"
                              [class.border-emerald]="earlyMethod() === method.value"
                              [class.bg-emerald-soft]="earlyMethod() === method.value"
                              [class.text-emerald]="earlyMethod() === method.value"
                              [class.border-border]="earlyMethod() !== method.value"
                              [class.bg-white]="earlyMethod() !== method.value"
                              [class.text-ink]="earlyMethod() !== method.value"
                            >
                              {{ method.label }}
                            </button>
                          }
                        </div>

                        @if (earlyMethod() !== 'EFECTIVO') {
                          <div>
                            <label
                              for="collections-early-op-input"
                              class="block text-xs font-bold text-ink mb-1"
                            >
                              N.º de operación <span class="text-danger">*</span>
                            </label>
                            <input
                              id="collections-early-op-input"
                              type="text"
                              maxlength="40"
                              required
                              [ngModel]="earlyOperationNumber()"
                              (ngModelChange)="earlyOperationNumber.set($event); earlyError.set(null)"
                              [attr.aria-invalid]="earlyError() ? 'true' : null"
                              aria-describedby="collections-early-op-help collections-early-error"
                              placeholder="OP-778219"
                              data-testid="collections-early-operation-input"
                              class="credi-input tabular-nums"
                              [class.border-danger]="!!earlyError()"
                            />
                            <p id="collections-early-op-help" class="text-[11px] text-muted mt-1">
                              Obligatorio para Yape/Plin o POS (4 a 40 caracteres).
                            </p>
                          </div>
                        }

                        @if (earlyError()) {
                          <div
                            id="collections-early-error"
                            role="alert"
                            data-testid="collections-early-error"
                            class="rounded-[8px] border border-danger-border bg-danger-bg p-2.5 text-xs font-medium text-danger"
                          >
                            {{ earlyError() }}
                          </div>
                        }

                        <div class="flex flex-col sm:flex-row gap-2">
                          <button
                            type="button"
                            (click)="confirmEarlySettlement(option)"
                            [disabled]="submittingEarly()"
                            data-testid="collections-early-confirm-btn"
                            class="credi-btn-primary flex-1 min-h-[44px] text-xs"
                          >
                            {{ submittingEarly() ? 'Liquidando...' : 'Confirmar liquidación' }}
                          </button>
                          <button
                            type="button"
                            (click)="cancelEarlySettlement()"
                            [disabled]="submittingEarly()"
                            data-testid="collections-early-cancel-btn"
                            class="credi-btn-secondary min-h-[44px] text-xs"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    }
                  </article>
                }
              </div>
            </section>
          }
        }
      }
    </app-shell-layout>
  `,
})
export class CollectionsPageComponent implements OnInit {
  private readonly clientsApi = inject(StoreClientsApiService);
  private readonly opsApi = inject(StoreOperationsApiService);
  private readonly authService = inject(AuthService);
  public readonly operationalClock = inject(OperationalClockService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  /** Store clients loaded for collection search. */
  public readonly clients = signal<ClientSummary[]>([]);

  /** Client list loading state. */
  public readonly clientsState = signal<'loading' | 'ready' | 'error'>('loading');

  /** Client list error detail. */
  public readonly clientsError = signal('');

  /** Search input string matching DNI, code, or name. */
  public readonly searchTerm = signal('');

  /** Currently selected client UUID. */
  public readonly selectedClientId = signal('');

  /** Pending collection summary for the selected client. */
  public readonly pendingSummary = signal<CollectionPendingSummary | null>(null);

  /** Informational summary when client has no overdue/due-today cutoff (cutOffId == null). */
  public readonly noOverdueSummary = signal<CollectionPendingSummary | null>(null);

  /** Pending collection query state. */
  public readonly pendingState = signal<'idle' | 'loading' | 'ready' | 'empty' | 'error'>('idle');

  /** Pending collection load error text. */
  public readonly pendingError = signal('');

  /** Selected payment tender method. */
  public readonly selectedMethod = signal<PaymentMethod>('EFECTIVO');

  /** Operation voucher reference when using Yape/Plin or POS. */
  public readonly operationNumber = signal('');

  /** Payment submission in-progress flag. */
  public readonly submitting = signal(false);

  /** Payment submission error text. */
  public readonly submitError = signal<string | null>(null);

  /** Emitted official payment receipt after collection succeeds. */
  public readonly receipt = signal<PaymentReceipt | null>(null);

  /** Date input bound to the evaluation date selector (YYYY-MM-DD). */
  public readonly selectedPaymentDate = signal<string>(this.operationalClock.operationalDate());

  /** Active evaluation date explicitly requested via Recalcular (null uses default endpoint). */
  public readonly evaluatedPaymentDate = signal<string | null>(null);

  /** Target ID of the early settlement card currently showing inline tender confirmation. */
  public readonly activeEarlyOptionId = signal<string | null>(null);

  /** Payment tender method chosen for early settlement. */
  public readonly earlyMethod = signal<PaymentMethod>('EFECTIVO');

  /** Operation voucher number for digital early settlement tenders. */
  public readonly earlyOperationNumber = signal('');

  /** Early settlement submission in-progress flag. */
  public readonly submittingEarly = signal(false);

  /** Early settlement inline validation or server error message. */
  public readonly earlyError = signal<string | null>(null);

  /** Active collection summary regardless of whether client has overdue cutoffs or is up to date. */
  public readonly activeSummary = computed(
    () => this.pendingSummary() ?? this.noOverdueSummary(),
  );

  /** Payment tender options matching Figure 9 tabs. */
  public readonly paymentMethods: { value: PaymentMethod; label: string }[] = [
    { value: 'EFECTIVO', label: 'Efectivo' },
    { value: 'YAPE_PLIN', label: 'Yape / Plin' },
    { value: 'POS', label: 'POS' },
  ];

  /** Clients filtered by searchTerm(). */
  public readonly filteredClients = computed(() => {
    const query = normalizeText(this.searchTerm());
    if (!query) {
      return this.clients();
    }
    return this.clients().filter(
      (c) =>
        normalizeText(c.documentNumber).includes(query) ||
        normalizeText(c.fullName).includes(query) ||
        normalizeText(c.clientCode).includes(query),
    );
  });

  private dateTouchedByUser = false;

  constructor() {
    effect(() => {
      this.operationalClock.syncVersion();
      if (!this.dateTouchedByUser) {
        this.selectedPaymentDate.set(this.operationalClock.operationalDate());
      }
    });
  }

  /**
   * Loads store clients and initializes the pending collection view.
   */
  public ngOnInit(): void {
    this.loadClients();
  }

  /**
   * Returns authenticated store commercial name.
   *
   * @returns Store display name.
   */
  public storeName(): string {
    return this.authService.user()?.storeName || 'Mi tienda';
  }

  /**
   * Formats today's operational clock date and time for the cash register header.
   *
   * @returns DD/MM/YYYY · HH:mm date string.
   */
  public todayLabel(): string {
    return this.operationalClock.todayLabel();
  }

  /**
   * Queries GET /api/store/clients and selects queryParam clientId or first debtor.
   */
  public loadClients(): void {
    this.clientsState.set('loading');
    this.clientsError.set('');

    this.clientsApi.listClients().subscribe({
      next: (items) => {
        this.clients.set(items);
        this.clientsState.set('ready');

        const qpClient = this.route.snapshot.queryParamMap.get('clientId');
        const preferred =
          (qpClient && items.some((c) => c.id === qpClient) ? qpClient : null) ??
          items.find((c) => c.currentDebt > 0)?.id ??
          items[0]?.id ??
          '';

        if (preferred) {
          this.onClientSelected(preferred);
        }
      },
      error: (err: unknown) => {
        this.clientsError.set(
          extractErrorMessage(err, 'No se pudo cargar la cartera de clientes.'),
        );
        this.clientsState.set('error');
      },
    });
  }

  /**
   * Filters clients by search text and auto-selects when a filtered match supersedes current selection.
   *
   * @param value Search input string.
   */
  public onSearchChange(value: string): void {
    this.searchTerm.set(value);
    const matches = this.filteredClients();
    if (matches.length > 0 && !matches.some((c) => c.id === this.selectedClientId())) {
      this.onClientSelected(matches[0].id);
    }
  }

  /**
   * Selects a client and loads their oldest unpaid cutoff via GET /api/store/collections/client/:id.
   *
   * @param clientId Selected client UUID.
   */
  public onClientSelected(clientId: string): void {
    if (!clientId) {
      return;
    }
    this.selectedClientId.set(clientId);
    this.submitError.set(null);
    this.operationNumber.set('');
    this.loadPendingForClient(clientId);
  }

  /**
   * Retries loading pending collection for the current client.
   */
  public reloadPending(): void {
    if (this.selectedClientId()) {
      this.loadPendingForClient(this.selectedClientId());
    }
  }

  /**
   * Updates the evaluation date input value and marks it as manually edited.
   *
   * @param value Date string (YYYY-MM-DD).
   */
  public onPaymentDateChange(value: string): void {
    this.dateTouchedByUser = true;
    this.selectedPaymentDate.set(value);
  }

  /**
   * Re-evaluates pending collection and early settlement figures for selectedPaymentDate().
   */
  public recalculatePending(): void {
    const chosenDate = this.selectedPaymentDate().trim();
    this.evaluatedPaymentDate.set(chosenDate || null);
    this.submitError.set(null);
    this.earlyError.set(null);
    if (this.selectedClientId()) {
      this.loadPendingForClient(this.selectedClientId());
    }
  }

  /**
   * Switches payment tender tab and clears operation reference when returning to cash.
   *
   * @param method Target PaymentMethod.
   */
  public selectMethod(method: PaymentMethod): void {
    this.selectedMethod.set(method);
    this.submitError.set(null);
    if (method === 'EFECTIVO') {
      this.operationNumber.set('');
    }
  }

  /**
   * Submits full cutoff settlement to POST /api/store/payments and emits printable receipt.
   *
   * @param summary Active CollectionPendingSummary.
   */
  public registerPayment(summary: CollectionPendingSummary): void {
    if (!summary.cutOffId) {
      return;
    }
    const method = this.selectedMethod();
    const op = this.operationNumber().trim();
    if (method === 'YAPE_PLIN' || method === 'POS') {
      if (!op) {
        this.submitError.set(
          'Ingresa el número de operación para cobros con Yape/Plin o POS.',
        );
        return;
      }
      if (!isValidDigitalOperationNumber(op)) {
        this.submitError.set(
          'El número de operación debe tener entre 4 y 40 caracteres (letras, números o guion, ej. OP-778219).',
        );
        return;
      }
    }

    this.submitting.set(true);
    this.submitError.set(null);
    const evalDate = this.evaluatedPaymentDate();

    this.opsApi
      .registerPayment({
        cutOffId: summary.cutOffId,
        amountReceived: summary.totalDueToday,
        paymentMethod: method,
        operationNumber: method === 'EFECTIVO' ? null : op,
        ...(evalDate ? { paymentDate: evalDate } : {}),
      })
      .subscribe({
        next: (emitted) => {
          this.submitting.set(false);
          this.receipt.set(emitted);
          this.operationNumber.set('');
          this.refreshClientsAndPending();
        },
        error: (err: unknown) => {
          this.submitting.set(false);
          this.submitError.set(
            extractErrorMessage(err, 'No se pudo registrar el cobro en caja.'),
          );
        },
      });
  }

  /**
   * Opens inline tender confirmation for an early settlement option.
   *
   * @param option Selected EarlySettlementOption.
   */
  public openEarlySettlement(option: EarlySettlementOption): void {
    this.activeEarlyOptionId.set(option.targetId);
    this.earlyMethod.set('EFECTIVO');
    this.earlyOperationNumber.set('');
    this.earlyError.set(null);
  }

  /**
   * Cancels the active early settlement inline confirmation panel.
   */
  public cancelEarlySettlement(): void {
    this.activeEarlyOptionId.set(null);
    this.earlyOperationNumber.set('');
    this.earlyError.set(null);
  }

  /**
   * Switches payment tender for early settlement and clears operation code on cash.
   *
   * @param method Target PaymentMethod.
   */
  public selectEarlyMethod(method: PaymentMethod): void {
    this.earlyMethod.set(method);
    this.earlyError.set(null);
    if (method === 'EFECTIVO') {
      this.earlyOperationNumber.set('');
    }
  }

  /**
   * Submits an early settlement request to POST /api/store/payments/early-settle and emits receipt.
   *
   * @param option Target EarlySettlementOption.
   */
  public confirmEarlySettlement(option: EarlySettlementOption): void {
    const method = this.earlyMethod();
    const op = this.earlyOperationNumber().trim();
    if (method === 'YAPE_PLIN' || method === 'POS') {
      if (!op) {
        this.earlyError.set(
          'Ingresa el número de operación para liquidaciones con Yape/Plin o POS.',
        );
        return;
      }
      if (!isValidDigitalOperationNumber(op)) {
        this.earlyError.set(
          'El número de operación debe tener entre 4 y 40 caracteres (letras, números o guion, ej. OP-778219).',
        );
        return;
      }
    }

    this.submittingEarly.set(true);
    this.earlyError.set(null);
    const evalDate = this.evaluatedPaymentDate();

    this.opsApi
      .registerEarlySettlement({
        targetType: option.targetType,
        targetId: option.targetId,
        amountReceived: option.totalToPayToday,
        paymentMethod: method,
        operationNumber: method === 'EFECTIVO' ? null : op,
        ...(evalDate ? { paymentDate: evalDate } : {}),
      })
      .subscribe({
        next: (emitted) => {
          this.submittingEarly.set(false);
          this.activeEarlyOptionId.set(null);
          this.earlyOperationNumber.set('');
          this.receipt.set(emitted);
          this.refreshClientsAndPending();
        },
        error: (err: unknown) => {
          this.submittingEarly.set(false);
          this.earlyError.set(
            extractErrorMessage(err, 'No se pudo registrar la liquidación anticipada.'),
          );
        },
      });
  }

  /**
   * Resolves the contracted compensatory rate label for the summary card badge.
   *
   * @param summary CollectionPendingSummary payload.
   * @returns Rate label string.
   */
  public compensatoryBadgeLabel(summary: CollectionPendingSummary): string {
    if (summary.compensatoryRateLabel) {
      return summary.compensatoryRateLabel;
    }
    const client = this.clients().find((c) => c.id === summary.clientId);
    if (client) {
      return `Comp.: TEA ${formatRatePercent(client.compAnnualEffectiveRateDecimal, 2)}`;
    }
    return 'Tasa compensatoria según contrato';
  }

  /**
   * Resolves the original compensatory interest component before overdue days accrued.
   *
   * @param summary CollectionPendingSummary payload.
   * @returns Non-negative original compensatory amount.
   */
  public originalCompAmount(summary: CollectionPendingSummary): number {
    if (
      summary.originalCompensatoryInterest !== undefined &&
      summary.originalCompensatoryInterest !== null
    ) {
      return summary.originalCompensatoryInterest;
    }
    const overdueComp = summary.overdueCompensatoryInterest ?? 0;
    return Math.max(0, Number((summary.imputationBreakdown.interesCompensatorio - overdueComp).toFixed(2)));
  }

  /**
   * Dismisses the emitted receipt card to continue collecting other pending lists.
   */
  public resetAfterReceipt(): void {
    this.receipt.set(null);
    this.reloadPending();
  }

  /**
   * Invokes browser print dialog for emitting a physical POS/ticket copy.
   */
  public printTicket(): void {
    window.print();
  }

  /**
   * Computes proportional horizontal bar width percentage (with visible minimum for positive amounts).
   *
   * @param part Component amount (mora, compensatory interest, or capital).
   * @param total Total due amount.
   * @returns Percentage width between 0 and 100.
   */
  public barPercent(part: number, total: number): number {
    if (total <= 0 || part <= 0) {
      return 0;
    }
    const raw = (part / total) * 100;
    return Math.min(100, Math.max(4, Number(raw.toFixed(2))));
  }

  /**
   * Builds prefilled WhatsApp URL for an emitted payment receipt.
   *
   * @param emitted Emitted PaymentReceipt.
   * @returns Encoded https://wa.me URL.
   */
  public receiptWhatsappUrl(emitted: PaymentReceipt): string {
    const client = this.clients().find((c) => c.id === emitted.clientId);
    const phone = client?.phone ?? '';
    return buildWhatsAppUrl(phone, buildPaymentReceiptWhatsAppMessage(emitted));
  }

  /**
   * Builds prefilled WhatsApp URL summarizing the pending collection amount.
   *
   * @param summary Pending CollectionPendingSummary.
   * @returns Encoded https://wa.me URL.
   */
  public pendingWhatsappUrl(summary: CollectionPendingSummary): string {
    const dueDateText = summary.paymentDueDate
      ? `Fecha límite: ${this.formatDate(summary.paymentDueDate)}.\n`
      : '';
    const msg =
      `Hola ${summary.clientName}, te recordamos tu lista de pago en ${this.storeName()}.\n` +
      dueDateText +
      `Total a pagar hoy: ${this.formatMoney(summary.totalDueToday, summary.currency)} ` +
      `(Mora: ${this.formatMoney(summary.imputationBreakdown.mora, summary.currency)}, ` +
      `Interés: ${this.formatMoney(summary.imputationBreakdown.interesCompensatorio, summary.currency)}, ` +
      `Capital: ${this.formatMoney(summary.imputationBreakdown.capital, summary.currency)}).\n` +
      `Pago total obligatorio en tienda (Art. 1221 C.C.).`;
    return buildWhatsAppUrl(summary.clientPhone, msg);
  }

  /**
   * Navigates to Screen 8 Account Statement for the currently selected client.
   */
  public goToAccountStatement(): void {
    const id = this.selectedClientId();
    if (id) {
      void this.router.navigate(['/store/accounts', id]);
    } else {
      void this.router.navigate(['/store/accounts']);
    }
  }

  /**
   * Navigates to the Store Clients list.
   */
  public goToClients(): void {
    void this.router.navigate(['/store/clients']);
  }

  /**
   * Computes uppercase two-letter client initials.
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
   * Formats monetary values using Credi currency formatting.
   *
   * @param amount Monetary amount.
   * @param currency Currency code ('PEN' | 'USD').
   * @returns Formatted string.
   */
  public formatMoney(amount: number, currency: CurrencyCode = 'PEN'): string {
    return formatCurrency(amount, currency);
  }

  /**
   * Formats ISO date strings into DD/MM/YYYY.
   *
   * @param isoValue ISO date string.
   * @returns Peruvian date string.
   */
  public formatDate(isoValue: string | null | undefined): string {
    return formatDateDDMMYYYY(isoValue);
  }

  /**
   * Formats ISO timestamp strings into DD/MM/YYYY HH:mm.
   *
   * @param isoValue ISO datetime string.
   * @returns Formatted date/time string.
   */
  public formatDateTime(isoValue: string): string {
    return formatDateTimeDDMMYYYY(isoValue);
  }

  private loadPendingForClient(clientId: string): void {
    this.pendingState.set('loading');
    this.pendingError.set('');
    this.pendingSummary.set(null);
    this.noOverdueSummary.set(null);
    this.activeEarlyOptionId.set(null);
    this.earlyError.set(null);

    const evalDate = this.evaluatedPaymentDate() ?? undefined;
    this.opsApi.getPendingCollection(clientId, evalDate).subscribe({
      next: (summary) => {
        if (!summary || !summary.cutOffId || summary.totalDueToday <= 0) {
          this.pendingSummary.set(null);
          this.noOverdueSummary.set(summary ?? null);
          this.pendingState.set('empty');
          return;
        }
        this.noOverdueSummary.set(null);
        this.pendingSummary.set(summary);
        this.pendingState.set('ready');
      },
      error: (err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          this.pendingSummary.set(null);
          this.noOverdueSummary.set(null);
          this.pendingState.set('empty');
          return;
        }
        this.pendingError.set(
          extractErrorMessage(err, 'No se pudo consultar la lista pendiente del cliente.'),
        );
        this.pendingState.set('error');
      },
    });
  }

  private refreshClientsAndPending(): void {
    this.clientsApi.listClients().subscribe({
      next: (items) => {
        this.clients.set(items);
        if (this.selectedClientId()) {
          this.loadPendingForClient(this.selectedClientId());
        }
      },
      error: () => {
        /* Fallback cleanly if background list refresh fails. */
      },
    });
  }
}
